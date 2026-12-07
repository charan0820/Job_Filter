import { MAX_TEXT } from "./core/model";

const maxDocumentBytes = 5 * 1024 * 1024;
const maxXmlBytes = 2 * 1024 * 1024;
const tooLong =
  "The résumé exceeds 64,000 characters. Paste the relevant section instead.";

class ResumeError extends Error {}

async function readPdf(file: File) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href;
  const data = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(data.subarray(0, 1024)).includes("%PDF-"))
    throw Error("This file could not be read as a PDF.");
  const task = getDocument({
    data,
    verbosity: 0,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    useWasm: false,
  });
  let text = "";
  try {
    const doc = await task.promise;
    if (doc.numPages > 40)
      throw new ResumeError("Choose a PDF of up to 40 pages.");
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const reader = page.streamTextContent().getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const item of value.items) {
          if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
          if (text.length > MAX_TEXT) throw new ResumeError(tooLong);
        }
      }
      page.cleanup();
    }
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException")
      throw Error(
        "This PDF is password-protected. Choose an unlocked copy or paste its text.",
      );
    if (error instanceof ResumeError) throw error;
    throw Error(
      "This PDF could not be read. Export a new PDF or paste the résumé text.",
    );
  } finally {
    await task.destroy();
  }
  if (!text.trim())
    throw Error(
      "This PDF has no selectable text. Choose a text-based PDF, a Word document, or paste the text.",
    );
  return text;
}

async function readWord(file: File) {
  const { ZipReader, BlobReader } =
    await import("@zip.js/zip.js/lib/zip-core-native.js");
  const archive = new ZipReader(new BlobReader(file), { useWebWorkers: false });
  try {
    const entries = await archive.getEntries();
    async function xmlPart(path: string) {
      const matches = entries.filter((e) => e.filename === path);
      const entry = matches[0];
      if (
        matches.length !== 1 ||
        entry.directory ||
        entry.encrypted ||
        entry.uncompressedSize > maxXmlBytes
      )
        throw Error();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let bytes = 0,
        xml = "";
      await entry.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            bytes += chunk.length;
            if (bytes > maxXmlBytes) throw Error();
            xml += decoder.decode(chunk, { stream: true });
          },
        }),
      );
      xml += decoder.decode();
      if (/<!DOCTYPE/i.test(xml)) throw Error();
      return new DOMParser().parseFromString(xml, "application/xml");
    }
    const types = await xmlPart("[Content_Types].xml");
    if (
      !Array.from(types.getElementsByTagNameNS("*", "Override")).some(
        (node) =>
          node.getAttribute("PartName") === "/word/document.xml" &&
          node.getAttribute("ContentType") ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml",
      )
    )
      throw Error();
    const document = await xmlPart("word/document.xml");
    const root = document.documentElement;
    const ns = root.namespaceURI;
    if (
      root.localName !== "document" ||
      ![
        "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
        "http://purl.oclc.org/ooxml/wordprocessingml/main",
      ].includes(ns ?? "")
    )
      throw Error();
    let text = "";
    for (const element of root.getElementsByTagNameNS(ns, "*")) {
      if (element.localName === "t") text += element.textContent ?? "";
      else if (["p", "tab", "br", "cr"].includes(element.localName))
        text += "\n";
      if (text.length > MAX_TEXT) throw new ResumeError(tooLong);
    }
    if (!text.trim())
      throw new ResumeError(
        "This Word document has no readable body text. Paste the résumé text instead.",
      );
    return text;
  } catch (error) {
    if (error instanceof ResumeError) throw error;
    throw Error(
      "This Word file could not be read. Choose an unlocked .docx or paste the résumé text.",
    );
  } finally {
    await archive.close();
  }
}

export async function readResume(file: File) {
  const ext = file.name.split(".").at(-1)?.toLowerCase();
  if (ext === "txt") {
    if (file.size > MAX_TEXT || (file.type && file.type !== "text/plain"))
      throw Error("Choose a UTF-8 .txt file up to 64 KB.");
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
    } catch {
      throw Error("The text file must use UTF-8 encoding.");
    }
  }
  if (ext !== "pdf" && ext !== "docx")
    throw Error("Choose a PDF, DOCX, or TXT file.");
  if (file.size > maxDocumentBytes)
    throw Error("Choose a PDF or DOCX file up to 5 MiB.");
  return ext === "pdf" ? readPdf(file) : readWord(file);
}
