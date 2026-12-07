/* Copyright (C) 2026 Luca Sabatucci
 * SPDX-License-Identifier: GPL-3.0-or-later
 */
#import <Cocoa/Cocoa.h>
#import <QuickLookUI/QuickLookUI.h>
#import <zlib.h>

static NSError *OCError(NSString *message) {
    return [NSError errorWithDomain:@"SegmentoQuickLook" code:1 userInfo:@{NSLocalizedDescriptionKey:message}];
}
static uint16_t U16(const uint8_t *p) { return p[0] | p[1] << 8; }
static uint32_t U32(const uint8_t *p) { return (uint32_t)U16(p) | (uint32_t)U16(p+2) << 16; }
static NSData *Read(NSFileHandle *file, uint64_t offset, NSUInteger size) {
    [file seekToFileOffset:offset];
    NSData *data = [file readDataOfLength:size];
    return data.length == size ? data : nil;
}
// Read only the ZIP index and preview, never extract the document or its assets.
NSData *SegmentoPreviewData(NSURL *url, NSError **error) {
    NSFileHandle *file = [NSFileHandle fileHandleForReadingFromURL:url error:error];
    if (!file) return nil;
    NSData *result = nil;
    @try {
        uint64_t size = [file seekToEndOfFile];
        NSUInteger n = (NSUInteger)MIN(size, 65557);
        NSData *tail = Read(file, size-n, n);
        const uint8_t *b = tail.bytes;
        NSInteger end = -1;
        for (NSInteger i = (NSInteger)n-22; i >= 0; i--) {
            if (U32(b+i) == 0x06054b50 && i+22+U16(b+i+20) == n) { end=i; break; }
        }
        if (end < 0) @throw [NSException exceptionWithName:@"ZIP" reason:@"Documento .oc non valido" userInfo:nil];
        uint32_t cdSize=U32(b+end+12), cdOffset=U32(b+end+16);
        if ((uint64_t)cdOffset+cdSize > size || cdSize > 16*1024*1024) @throw [NSException exceptionWithName:@"ZIP" reason:@"Indice del documento non valido" userInfo:nil];
        NSData *index = Read(file, cdOffset, cdSize); b=index.bytes;
        for (NSUInteger pos=0; pos+46<=index.length;) {
            const uint8_t *e=b+pos;
            if (U32(e)!=0x02014b50) break;
            NSUInteger names=U16(e+28), next=pos+46+names+U16(e+30)+U16(e+32);
            if (next>index.length) break;
            NSString *name=[[NSString alloc] initWithBytes:e+46 length:names encoding:NSUTF8StringEncoding];
            if ([name isEqualToString:@"preview.png"]) {
                uint32_t compressed=U32(e+20), plain=U32(e+24), local=U32(e+42);
                uint16_t method=U16(e+10);
                if (!plain || plain>32*1024*1024 || compressed>32*1024*1024) break;
                NSData *header=Read(file,local,30);
                const uint8_t *h=header.bytes;
                if (!h || U32(h)!=0x04034b50) break;
                uint64_t start=(uint64_t)local+30+U16(h+26)+U16(h+28);
                if (start+compressed>size) break;
                NSData *packed=Read(file,start,compressed);
                if (method==0 && compressed==plain) result=packed;
                else if (method==8) {
                    NSMutableData *out=[NSMutableData dataWithLength:plain];
                    z_stream z={0}; z.next_in=(Bytef *)packed.bytes; z.avail_in=compressed;
                    z.next_out=out.mutableBytes; z.avail_out=plain;
                    if (inflateInit2(&z,-MAX_WBITS)==Z_OK) {
                        int status=inflate(&z,Z_FINISH);
                        if (status==Z_STREAM_END && z.total_out==plain) result=out;
                        inflateEnd(&z);
                    }
                }
                if (result && (uint32_t)crc32(0,result.bytes,(uInt)result.length)!=U32(e+16)) result=nil;
                break;
            }
            pos=next;
        }
        if (!result && error) *error=OCError(@"Anteprima assente o non valida. Apri e salva il documento con Segmento.");
    } @catch (NSException *exception) {
        if (error) *error=OCError(exception.reason ?: @"Documento non leggibile");
    } @finally { [file closeFile]; }
    return result;
}

@interface SegmentoPreviewController : NSViewController <QLPreviewingController>
@property NSImageView *imageView;
@property NSTextField *caption;
@end
@implementation SegmentoPreviewController
- (void)loadView {
    self.view=[[NSView alloc] initWithFrame:NSMakeRect(0,0,800,600)];
    self.imageView=[[NSImageView alloc] initWithFrame:NSMakeRect(12,40,776,548)];
    self.imageView.imageScaling=NSImageScaleProportionallyUpOrDown;
    self.imageView.autoresizingMask=NSViewWidthSizable|NSViewHeightSizable;
    self.imageView.accessibilityLabel=@"Anteprima del diagramma Segmento";
    [self.view addSubview:self.imageView];
    self.caption=[NSTextField labelWithString:@"Prima area del documento"];
    self.caption.frame=NSMakeRect(12,10,776,22); self.caption.alignment=NSTextAlignmentCenter;
    self.caption.textColor=NSColor.secondaryLabelColor; self.caption.autoresizingMask=NSViewWidthSizable|NSViewMaxYMargin;
    [self.view addSubview:self.caption]; self.preferredContentSize=NSMakeSize(800,600);
}
- (void)preparePreviewOfFileAtURL:(NSURL *)url completionHandler:(void (^)(NSError *))handler {
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0), ^{
        NSError *error=nil; NSData *data=SegmentoPreviewData(url,&error);
        NSImage *image=data ? [[NSImage alloc] initWithData:data] : nil;
        dispatch_async(dispatch_get_main_queue(), ^{
            if (!self.isViewLoaded) [self loadView];
            self.imageView.image=image;
            self.caption.stringValue=image ? @"Prima area del documento" : @"Anteprima non disponibile: apri e salva il documento con Segmento.";
            handler(image ? nil : (error ?: OCError(@"Immagine di anteprima non valida")));
        });
    });
}
@end
