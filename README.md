# InkDigi - handwritten notes to Word, Excel, PDF
React + Vite project. Runs fully in the browser (Tesseract.js OCR), no backend.

    npm install
    npm run dev          # local dev
    npm run build        # production build in dist/ (any static host)
    SINGLE=1 npm run build   # one self-contained dist/index.html, opens by double-click

Edit name/college/languages in src/config.js. Pages: Home, Convert, How it works, FAQ, About.

## Translation (Hindi, Marathi, English)
After a page is read, the Result box has a Translate list: Original text, Hindi, Marathi, English. Picking a
language replaces the text in the box with its translation, so you can correct it by hand, and the Word,
Excel, PDF and TXT buttons then save the translated version. "Back to original" brings your own text back
without reading the photos again. The targets are the `translateTo` list in src/config.js.

The translation is the same /api/ocr function with a `translateOnly` request, so it uses the same
DEEPSEEK_API_KEY and needs no new setting. Long text goes in parts of about 2500 characters, one request
each, and the parts are joined again in the same order.
