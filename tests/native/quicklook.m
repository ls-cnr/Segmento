// Copyright (C) 2026 Luca Sabatucci
// SPDX-License-Identifier: GPL-3.0-or-later
#import <Cocoa/Cocoa.h>
#import <ImageIO/ImageIO.h>
extern NSData *SegmentoPreviewData(NSURL *, NSError **);
int main(int argc, const char **argv) { @autoreleasepool {
 for(int i=1;i<argc;i++){
  NSError *error=nil; NSData *png=SegmentoPreviewData([NSURL fileURLWithPath:@(argv[i])],&error);
  if(!png){fprintf(stderr,"FAIL %s: %s\n",argv[i],error.localizedDescription.UTF8String);return 1;}
  CGImageSourceRef src=CGImageSourceCreateWithData((__bridge CFDataRef)png,NULL);
  NSDictionary *meta=src?CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(src,0,NULL)):nil;
  if(src)CFRelease(src);
  if(!meta){fprintf(stderr,"FAIL PNG\n");return 2;}
  printf("PASS %s: %lu bytes, %s x %s\n",argv[i],(unsigned long)png.length,[meta[(NSString *)kCGImagePropertyPixelWidth] description].UTF8String,[meta[(NSString *)kCGImagePropertyPixelHeight] description].UTF8String);
 }
 return 0;
}}
