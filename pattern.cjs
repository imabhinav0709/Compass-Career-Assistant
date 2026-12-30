const React = require("react"),
  icons = require("lucide-react"),
  render = require("react-dom/server").renderToStaticMarkup;
let seed = 48;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const names =
  "Rocket PencilRuler Clouds MessageCircle GraduationCap Headphones Send Star Globe BookOpen BriefcaseBusiness Lightbulb Coffee Compass CodeXml Trophy Brain Smile Camera Paperclip Heart Laptop MapPin Music Sparkles Telescope Plane NotebookPen Leaf Sun Target Palette Globe MessageSquareText Lamp PenTool".split(
    " ",
  );
let svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420" viewBox="0 0 420 420">';
for (let i = 0; i < 36; i++) {
  let x = (i % 6) * 70 + 32 + rand() * 12 - 6,
    y = Math.floor(i / 6) * 70 + 32 + rand() * 10 - 5,
    w = 23 + Math.floor(rand() * 16);
  svg +=
    '<g transform="translate(' +
    x +
    " " +
    y +
    ") rotate(" +
    (rand() * 62 - 31) +
    ") translate(" +
    -w / 2 +
    " " +
    -w / 2 +
    ')">' +
    render(
      React.createElement(icons[names[i]] || icons.Cloud, {
        size: w,
        color: "#968878",
        strokeWidth: 1.1,
      }),
    ) +
    "</g>";
  svg +=
    '<path transform="translate(' +
    (x + 29) +
    " " +
    (y + 27) +
    ')" stroke="#968878" stroke-width="1.4" fill="none" stroke-linecap="round" d="' +
    [
      "M-4 0h8M0 -4v8",
      "M-6 1q4 -7 7 0t7 -1",
      "M0 0a2 2 0 1 0 0 .1",
      "M-5 3l3-6 3 6z",
    ][Math.floor(rand() * 4)] +
    '"/>';
}
require("fs").writeFileSync("public/doodles.svg", svg + "</svg>");
