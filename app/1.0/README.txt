SEGMENTO — WEB EDITION

Use online, with no installation:
https://ls-cnr.github.io/Segmento/app/1.0/

User manual:
https://ls-cnr.github.io/Segmento/1.0/

LOCAL USE
1. Extract the complete ZIP archive. Keep index.html, css, js and assets together.
2. Install Python 3 if it is not already available.
3. Open a terminal in this extracted folder and run:
   macOS / Linux:  python3 serve.py
   Windows:        py -3 serve.py
   (Use python serve.py if that is your Python 3 command.)
4. A browser opens at http://127.0.0.1:8000/. Keep the terminal open while using it.
5. Press Ctrl+C in the terminal when finished. If port 8000 is busy, add --port 8001.

Do not open index.html directly as a file:// URL: import libraries and WebAssembly
need an HTTP server. Any static HTTP server can serve this folder; the included
server is a convenience and uses only the Python standard library.

The local package includes the application, libraries, fonts and WebAssembly;
no npm install, Rust compiler or desktop installer is required. After extraction
and with Python installed, local use does not require an Internet connection.

PLATFORMS AND FILES
The web edition targets modern desktop browsers on Windows, macOS and Linux.
Save/export uses browser file dialogs where available, or downloads otherwise.
Repeated saves may create new downloaded copies. Save your .oc documents before
closing or reloading the tab. Finder Quick Look and native macOS menus/file
associations belong to the desktop edition. Mobile/touch use is not a validated
1.0 target. Browser engines have been checked on macOS, not on every OS/browser
combination.

LANGUAGE
The application interface is currently in Italian. Text localization is planned
for upcoming updates. This guide and the user manual are in English.

Copyright (C) 2026 Luca Sabatucci. GPL-3.0-or-later; see LICENSE and NOTICE.md.
Source: https://github.com/ls-cnr/Segmento
