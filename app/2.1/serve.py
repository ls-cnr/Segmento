#!/usr/bin/env python3
# Copyright (C) 2026 Luca Sabatucci
# SPDX-License-Identifier: GPL-3.0-or-later
"""Serve the extracted Segmento web edition on this computer using Python 3."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000, help='Local port (default: 8000; 0 chooses a free port)')
    parser.add_argument('--no-browser', action='store_true', help='Print the URL without opening a browser')
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    if not (root / 'index.html').is_file():
        parser.error('Run the serve.py included in the extracted Segmento web package.')
    class Handler(SimpleHTTPRequestHandler):
        extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.wasm': 'application/wasm', '.js': 'text/javascript'}
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), partial(Handler, directory=str(root)))
    except OSError as error:
        parser.exit(1, 'Cannot start local server: ' + str(error) + '\nTry another port, for example --port 8001.\n')
    url = 'http://127.0.0.1:' + str(server.server_port) + '/'
    print('Segmento web: ' + url + '\nKeep this terminal open. Press Ctrl+C to stop.', flush=True)
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nSegmento local server stopped.')
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
