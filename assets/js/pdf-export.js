/* Convierte las hojas de cotización (HTML tamaño A4) en un PDF idéntico a lo que se ve.
   Se empaqueta con esbuild y se carga solo al descargar. */
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";

/* Un sobrante sin nada escrito no merece una página. */
function blank(ctx, width, height) {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < data.length; i += 4) if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) return false;
  return true;
}
export async function exportSheets(sheets, filename, options = {}) {
  // «landscape»: A4 echada, para tablas anchas como el estado de cuenta.
  const [w, h] = options.landscape ? [297, 210] : [210, 297];
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: options.landscape ? "l" : "p", compress: true });
  let first = true;
  for (const sheet of sheets) {
    const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
    // Una hoja más larga que A4 se reparte en varias páginas.
    const pageHeight = Math.round(canvas.width * h / w);
    for (let top = 0; top === 0 || top < canvas.height - 8; top += pageHeight) {
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = Math.min(pageHeight, canvas.height - top);
      const ctx = slice.getContext("2d");
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, top, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      if (top > 0 && blank(ctx, slice.width, slice.height)) continue;
      if (!first) pdf.addPage();
      first = false;
      pdf.addImage(slice.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, w, slice.height * w / canvas.width);
    }
  }
  // Con «blob» devuelve el archivo para guardarlo en una carpeta elegida.
  if (options.blob) return pdf.output("blob");
  pdf.save(filename);
}
/* Una hoja como imagen PNG, del alto de su contenido (estado de cuenta para enviar por WhatsApp). */
export async function exportImage(sheet) {
  const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
  return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error("No se pudo crear la imagen.")), "image/png"));
}
