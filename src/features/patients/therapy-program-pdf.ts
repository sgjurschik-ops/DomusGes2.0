import { PDFDocument } from "pdf-lib";
import type { Activity } from "./therapy-activities";

// Render locally so that user-entered goals can use any browser-supported script.
export async function downloadHomeProgram(
  goal: string,
  activities: Activity[],
  minutes: number,
  supported: boolean,
) {
  const pdf = await PDFDocument.create();
  for (const [index, activity] of activities.entries()) {
    const canvas = document.createElement("canvas");
    canvas.width = 1120;
    canvas.height = 1584;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Canvas unavailable");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1120, 1584);
    let y = 100;
    function paragraph(value: string, size: number, bold = false) {
      const c = ctx!;
      c.fillStyle = "#174d49";
      c.font = (bold ? "bold " : "") + size + "px sans-serif";
      let line = "";
      for (const word of value.split(/\s+/)) {
        for (const char of (line ? " " : "") + word) {
          if (c.measureText(line + char).width > 930) {
            const space = line.lastIndexOf(" ");
            if (space > 0) {
              c.fillText(line.slice(0, space), 80, y);
              line = line.slice(space + 1);
            } else {
              c.fillText(line, 80, y);
              line = "";
            }
            y += size * 1.35;
          }
          line += char;
        }
      }
      c.fillText(line, 80, y);
      y += size * 1.45 + 12;
    }
    paragraph("Programa domiciliario · Terapia ocupacional", 32, true);
    paragraph(activity.name, 44, true);
    // Long clinical goals are handled as a separate wrapping block below the exercise.
    const img = new Image();
    img.src = "/to-em/" + activity.image + ".jpg";
    await img.decode();
    ctx.drawImage(img, 80, y, 245, 245);
    y += 297;
    paragraph("Material · " + activity.material, 28, true);
    paragraph(activity.how, 32);
    paragraph("Adaptación acordada", 28, true);
    paragraph(supported ? activity.easy : activity.hard, 30);
    paragraph(
      "Hasta " +
        minutes +
        " min. Haz pausas antes de perder precisión. Interrumpe si aparece dolor o aumenta la fatiga.",
      28,
    );
    // Keep the full goal legible across pages when free text is unusually long.
    let chunk = "";
    for (const word of goal.match(/\S{1,35}/gu) ?? []) {
      if (chunk.length + word.length > 225) {
        paragraph("Objetivo · " + chunk, 24);
        chunk = "";
        if (y > 1280) {
          await flush();
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, 1120, 1584);
          y = 100;
        }
      }
      chunk += (chunk ? " " : "") + word;
    }
    if (chunk) paragraph("Objetivo · " + chunk, 24);
    async function flush() {
      const png = await pdf.embedPng(canvas.toDataURL("image/png"));
      pdf
        .addPage([595, 842])
        .drawImage(png, { x: 0, y: 0, width: 595, height: 842 });
    }
    ctx.fillText(
      "Actividad " + (index + 1) + " de " + activities.length,
      80,
      1510,
    );
    await flush();
  }
  const bytes = await pdf.save();
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Programa-domiciliario-TO.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
