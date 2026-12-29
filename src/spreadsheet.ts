import { zipSync, strToU8 } from "fflate";
import { workbook } from "./workbook";
import type { Meal } from "./shared";
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const types = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
function links(parts: string[][]) {
  return (
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    parts
      .map(
        ([type, path], i) =>
          '<Relationship Id="rId' +
          (i + 1) +
          '" Type="' +
          rel +
          "/" +
          type +
          '" Target="' +
          path +
          '"/>',
      )
      .join("") +
    "</Relationships>"
  );
}
const base = {
  "[Content_Types].xml": strToU8(
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      [
        ["workbook", "sheet.main"],
        ["styles", "styles"],
        ["worksheets/sheet1", "worksheet"],
        ["worksheets/sheet2", "worksheet"],
      ]
        .map(
          ([name, type]) =>
            '<Override PartName="/xl/' +
            name +
            '.xml" ContentType="' +
            types +
            type +
            '+xml"/>',
        )
        .join("") +
      "</Types>",
  ),
  "_rels/.rels": strToU8(links([["officeDocument", "xl/workbook.xml"]])),
  "xl/_rels/workbook.xml.rels": strToU8(
    links([
      ["worksheet", "worksheets/sheet1.xml"],
      ["worksheet", "worksheets/sheet2.xml"],
      ["styles", "styles.xml"],
    ]),
  ),
  "xl/styles.xml": strToU8(
    '<styleSheet xmlns="' +
      ns +
      '"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0 &quot;₫&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF047857"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" applyAlignment="1"><alignment wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  ),
};
function escape(s: string) {
  return s
    .replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
// Store small OOXML parts without DEFLATE to bound CPU. Only trusted numeric cells have formulas.
export function spreadsheet(days: Meal[], level: 0 | 1 = 0) {
  const sheets = workbook(days);
  const files: Record<string, Uint8Array> = { ...base };
  files["xl/workbook.xml"] = strToU8(
    '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      sheets
        .map(
          ({ sheet }, i) =>
            '<sheet name="' +
            escape(sheet) +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join("") +
      "</sheets></workbook>",
  );
  sheets.forEach(({ data, columns }, index) => {
    let xml =
      '<worksheet xmlns="' +
      ns +
      '"><cols>' +
      columns
        .map(
          ({ width }, i) =>
            '<col min="' +
            (i + 1) +
            '" max="' +
            (i + 1) +
            '" width="' +
            Math.max(width, 14) +
            '" customWidth="1"/>',
        )
        .join("") +
      "</cols><sheetData>";
    data.forEach((row, i) => {
      xml += '<row r="' + (i + 1) + '">';
      row.forEach((cell, j) => {
        if (cell == null) return;
        const obj =
          typeof cell === "object" && !(cell instanceof Date)
            ? cell
            : undefined;
        const v = obj ? obj.value : cell;
        const style = !i ? 1 : obj?.format ? 2 : obj?.wrap ? 3 : 0;
        xml +=
          '<c r="' +
          String.fromCharCode(65 + j) +
          (i + 1) +
          '" s="' +
          style +
          '"';
        xml +=
          typeof v === "number"
            ? ">" +
              (obj?.formula ? "<f>" + obj.formula + "</f>" : "") +
              "<v>" +
              v +
              "</v></c>"
            : ' t="inlineStr"><is><t xml:space="preserve">' +
              escape(String(v ?? "")) +
              "</t></is></c>";
      });
      xml += "</row>";
    });
    files["xl/worksheets/sheet" + (index + 1) + ".xml"] = strToU8(
      xml + "</sheetData></worksheet>",
    );
  });
  return new Blob([new Uint8Array(zipSync(files, { level }))], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
