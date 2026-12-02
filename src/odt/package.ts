import { enc, x } from './xml';

export function mimetype(): Uint8Array {
  return enc.encode('application/vnd.oasis.opendocument.text');
}

export function manifest(): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
  <manifest:file-entry manifest:full-path="/"            manifest:media-type="application/vnd.oasis.opendocument.text"/>
  <manifest:file-entry manifest:full-path="content.xml"  manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="styles.xml"   manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="meta.xml"     manifest:media-type="text/xml"/>
  <manifest:file-entry manifest:full-path="settings.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`);
}

export function meta(title: string, author: string): Uint8Array {
  const now = new Date().toISOString();
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:dc="http://purl.org/dc/elements/1.1/"
  xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
  office:version="1.2">
  <office:meta>
    <dc:title>${x(title)}</dc:title>
    <dc:creator>${x(author)}</dc:creator>
    <meta:creation-date>${now}</meta:creation-date>
    <dc:date>${now}</dc:date>
    <meta:generator>Obsidian Théâtre Writer</meta:generator>
  </office:meta>
</office:document-meta>`);
}

export function settings(): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-settings xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" office:version="1.2">
  <office:settings/>
</office:document-settings>`);
}

export function content(body: string): Uint8Array {
  return enc.encode(`<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
  xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
  xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
  xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
  xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
  office:version="1.2">
  <!-- LibreOffice n'applique une page maîtresse que depuis un style automatique. Changer de page
       maîtresse ouvre une nouvelle page : l'acte n'a pas besoin de saut de page. -->
  <office:automatic-styles>
    <style:style style:name="TheatreTitlePage" style:family="paragraph" style:parent-style-name="TheatreTitle" style:master-page-name="TheatreFirst"/>
    <style:style style:name="TheatreActPage" style:family="paragraph" style:parent-style-name="TheatreAct" style:master-page-name="TheatreOpening"/>
  </office:automatic-styles>
  <office:body>
    <office:text>
${body}    </office:text>
  </office:body>
</office:document-content>`);
}
