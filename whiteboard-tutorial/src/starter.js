const note = (id, x, y, angle, fill, text) => ({
  id, type: "NOTE", x1: x, y1: y, x2: x + 192, y2: y + 172, angle, fill, text, stroke: "#24232c"
});
const art = (text, x, y, width, height) => ({
  id: text, type: "ART", text, x1: x, y1: y, x2: x + width, y2: y + height
});

export const starter = {
  title: "Brainstorm board",
  elements: [
    art("upperLeft", -231, -144, 126, 84),
    art("upperRight", 105, -144, 126, 84),
    art("lowerLeft", -231, 43, 134, 96),
    art("lowerRight", 101, 43, 134, 96),
    art("bulb", -48, -159, 96, 99),
    art("underline", -120, 31, 245, 25),
    art("stars", -194, -36, 49, 53),
    art("spark", 154, -36, 45, 48),
    art("swirl", -44, 106, 94, 60),
    { id: "heading", type: "TEXT", x1: -128, y1: -53, x2: 128, y2: 38,
      text: "Big idea", size: 72, stroke: "#22212b", bold: true, angle: -3 },
    note("goal", -431, -230, -5, "#ffeb92", "The goal\nWhat are we\ntrying to solve?"),
    note("people", 243, -229, 5, "#ffc9dd", "Audience\nWho are we\nbuilding for?"),
    note("ideas", -422, 58, 4, "#aff0d6", "Ideas\nThink big,\nno limits!"),
    note("next", 237, 59, -4, "#cfc4ff", "Next steps\nPick a direction\nand try it out")
  ]
};

// Hand-drawn paths in board coordinates. The notes and lettering are editable.
const paths = {
  upperLeft: ["M122 81 Q109 10 5 11 M23 0 Q7 5 3 11 L20 26"],
  upperRight: ["M4 80 Q29 14 121 10 M100 0 L122 10 Q115 19 106 27"],
  lowerLeft: ["M130 3 Q107 80 6 82 M23 67 L5 82 L27 93"],
  lowerRight: ["M3 3 Q36 80 129 81 M110 67 L130 81 L110 93"],
  bulb: [
    "M37 72 C36 57 20 56 22 37 C25 4 76 8 73 40 C72 57 60 59 58 71 Z",
    "M43 70 L38 42 Q46 50 49 42 Q53 49 59 41 L52 70 M38 78 L58 76 M40 84 L56 82 M45 89 Q50 94 53 88",
    "M6 46 L13 45 M9 20 L16 25 M26 4 L31 11 M51 1 L50 7 M75 8 L70 15 M83 29 L92 25 M82 47 L90 50"
  ],
  underline: ["M2 17 Q99 -1 237 5 Q142 6 101 16 Q170 9 210 12"],
  stars: ["M17 1 Q19 18 33 19 Q20 21 17 38 Q14 22 2 20 Q15 17 17 1 Z M40 34 L41 51 M34 43 L48 41"],
  spark: ["M13 2 L4 14 M22 22 L40 17 M23 35 L35 41"],
  swirl: ["M2 7 C25 42 65 41 53 17 C41 -6 5 50 86 48 M75 38 L87 48 L75 56"]
};

export function drawArt(ctx, e) {
  const pathsForItem = Object.hasOwn(paths, e.text) ? paths[e.text] : [];
  ctx.translate(e.x1, e.y1);
  ctx.lineWidth = e.text === "underline" ? 5 : 3.2;
  if (["underline", "spark", "swirl"].includes(e.text)) ctx.strokeStyle = "#8054ef";
  pathsForItem.forEach((d, i) => {
    const path = new Path2D(d);
    if (!i && ["stars", "bulb"].includes(e.text)) {
      ctx.fillStyle = "#ffda4e";
      ctx.fill(path);
    }
    ctx.stroke(path);
  });
}
