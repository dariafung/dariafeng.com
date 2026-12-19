const $ = (q) => document.querySelector(q),
  all = (q) => Array.from(document.querySelectorAll(q));

// Keep existing bookmarks working after the move to individual pages.
function followBookmark() {
  const [section, project] = location.hash.slice(1).split("/");
  if (section === "blog") location.replace("blog.html" + location.hash);
  if (section === "climbing" || section === "sports") location.replace("map.html");
  if (section === "projects" || section === "career") {
    const key = ["sheepift", "fitcheck", "otf"].includes(project) ? project : "sheepift";
    location.replace("details.html#" + key);
  }
}
followBookmark();
addEventListener("hashchange", followBookmark);
const buttons = all(".tab");
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
  fact = 0,
  choice = -1;
const stories = [
  "I’ve read three different versions of Fabre’s <em>Souvenirs entomologiques</em>.",
  null,
  "My favorite Ted Chiang story is “Story of Your Life.”",
];
function tell() {
  const paper = $(".paper");
  paper.classList.toggle("quiz", fact === 1);
  if (fact !== 1) {
    paper.innerHTML = stories[fact];
  } else {
    const names = ["Ballet", "Chinese folk", "Hip-hop"];
    const answer = choice !== -1;
    const prompt = "Which dance did I study the longest?";
    const rows = names
      .map((name, i) => {
        const time = i === 1 ? "7 years" : "6 months";
        return !answer
          ? '<button type="button">' + name + "</button>"
          : '<div class="result-row ' +
              (i === 1 ? "winner" : "") +
              '" style="--len:' +
              (i === 1 ? "100%" : "7.14%") +
              '"><span>' +
              name +
              (i === choice ? (i === 1 ? " ✓" : " ×") : "") +
              "</span><span>" +
              time +
              "</span></div>";
      })
      .join("");
    const reply = (choice === 1 ? "Yep!" : "Nope.") + "<br>I can’t do any of them now.";
    paper.innerHTML =
      (answer ? "" : prompt) +
      '<div class="answers">' +
      rows +
      "</div>" +
      (answer ? '<div class="reply" role="status">' + reply + "</div>" : "");
    paper.querySelectorAll(".answers button").forEach(
      (b, i) =>
        (b.onclick = (ev) => {
          ev.stopPropagation();
          choice = i;
          tell();
          $(".pocket").focus({ preventScroll: true });
        }),
    );
  }
  $(".pocket").innerHTML = "<span>" + "Draw another ↑" + "</span>";
}
function paint() {
  const cover = $(".card:first-child img");
  const ext = paused ? "png" : "gif";
  if (!cover.src.endsWith(ext)) cover.src = "assets/home/sheepift." + ext;
  $(".ctrl").textContent = paused ? "▷" : "Ⅱ";
  $(".ctrl").setAttribute("aria-label", paused ? "Play" : "Pause");
  tell();
}
buttons[1].onclick = () => $(".pocket").click();

$(".paper").onclick = () => {
  if (fact !== 1) $(".pocket").click();
};
$(".ctrl").onclick = () => {
  paused = !paused;
  paint();
};
$(".pocket").onclick = () => {
  choice = -1;
  fact = (fact + 1) % 3;
  tell();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    $(".paper").animate(
      [
        { transform: "translateY(45px)" },
        { transform: "translateY(-10px)" },
        { transform: "rotate(3deg)" },
      ],
      { duration: 400 },
    );
};
paint();
