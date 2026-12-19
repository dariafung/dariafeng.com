const data = [
  {
    key: "sheepift",
    role: "I built the second level, including the feeding troughs, wool carts and cloning machines.",
    style: "sheep",
    name: "Sheepift",
    event: "GitHub Game Off 2026",
    intro: "Please take care of these sheep. Do not take too much from them.",
    description:
      "Pick up a sheep and shake the wool off. Spend it on a barber stand, a birthday cake or fresher grass. A little later, the shop starts selling a cloning machine.",
    url: "https://blizzardfan.itch.io/sheepift",
    image: "sheep-play",
    caption: "The meadow, early in the game",
    toy: "lamb",
    hint: "Give the sheep a little bounce",
    heading: "A shop you can read in pictures",
    body: "A sheep goes in, a barber gets to work, a ball of wool comes out. Each shop card draws a little equation. Hover over one in the game to see the words.",
    detail: "sheep-cards",
    sub: "The shop cards",
    after: "How much is enough?",
    afterbody:
      "Fresher grass helps the sheep. A cloning machine helps you collect more wool. Both are a click away in the same shop. When would you stop buying?",
  },
  {
    key: "fitcheck",
    style: "fit",
    name: "FITCHECK",
    event: "Meta AI Developer Hackathon",
    intro: "Would you wear it with anything you already own?",
    description:
      "Send FITCHECK a screenshot before you buy. It shows you outfits you could make, the closest piece you already own, and a score out of 100 with a reason for each part.",
    url: "https://fitcheck-chi-eight.vercel.app",
    action: "Open FITCHECK",
    demo: "https://youtu.be/xe8aQe6iH_k",
    image: "fitcheck-closet",
    caption: "Inside the demo closet",
    toy: "album",
    hint: "Flip through the closet",
    heading: "How I designed the score",
    body: "I used AI to judge how well a piece suits you and flag near-duplicates. Together, those account for 50 points. For the other 50, my code compares complete outfits before and after adding the piece. A top earns extra points if it finally gives you a way to wear a skirt you couldn’t match.",
    extra:
      '<div class="score">' +
      [
        "Suits you",
        "Outfits it makes",
        "Makes previously unpaired items usable",
        "Fills a gap",
        "Avoids a repeat",
      ]
        .map((t, i) => {
          const n = [40, 20, 15, 15, 10][i];
          return '<div style="--n:' + n * 2.5 + '%"><span>' + t + "</span><b>" + n + "</b></div>";
        })
        .join("") +
      "</div>",
    role: "I designed FITCHECK’s purchase check and system architecture, then built the backend. I integrated three AI models to turn product screenshots into closet entries, isolate garments in photos, and capture what you like or dislike from voice notes.",
  },
  {
    key: "otf",
    role: "I developed the game concept and handled testing and debugging.",
    style: "otf",
    name: "Outside The Frame",
    event: "Micro Jam 067",
    intro: "You’re a toymaker at the Bureau of Toys No. 7.",
    description:
      "By day you build toy planes for the State. When the guard looks away, duck under the bench and work on a real one. At night, stay out of the searchlight as you put it together.",
    url: "https://blizzardfan.itch.io/outside-the-frame",
    image: "otf-play",
    caption: "Day shift at the workbench",
    toy: "plane",
    hint: "Send the plane up for a test flight",
    heading: "Watch the red circle.",
    body: "Almost everything in the room is the color of soot, paper or wood. The guard wears bright red. The spot he’s watching is the same red, so a glance tells you when it’s safe to move.",
    detail: "otf-guard",
    sub: "The guard’s gaze crossing the bench",
  },
];
const main = document.querySelector("main"),
  next = document.querySelector("#next"),
  dialog = document.querySelector("dialog");
function shot(file, caption, kind = "") {
  return (
    '<figure class="' +
    kind +
    '"><button class="pic" aria-label="Enlarge ' +
    caption +
    '"><img src="assets/detail/' +
    file +
    '.webp" alt="' +
    caption +
    '"></button><figcaption>' +
    caption +
    "</figcaption></figure>"
  );
}
function display() {
  const idx = Math.max(
      0,
      data.findIndex((item) => item.key === location.hash.slice(1)),
    ),
    d = data[idx],
    n = data[(idx + 1) % data.length];
  document.documentElement.dataset.work = d.key;
  document.title = d.name + " · Daria Feng";
  document.querySelectorAll("nav div a").forEach((a, i) => {
    if (i === idx) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  next.href = "#" + n.key;
  next.textContent = "Next · " + n.name + " →";
  main.innerHTML = `<article class="${d.style}"><section><header>
<p class="kicker">${d.event}</p><h1>${d.key === "otf" ? "Outside<br>The Frame" : d.name}</h1>
<p class="role">${d.role}</p><p class="intro">${d.intro}</p>
<p style="margin-top:12px">${d.description}</p>
<div class="actions"><a class="out" target="_blank" rel="noopener" href="${d.url}">${d.action || "Play on itch.io"} <span>↗</span></a>${d.demo ? '<a class="under" href="' + d.demo + '" target="_blank" rel="noopener">Demo video ↗</a>' : '<span class="by" style="margin:0">Mouse only</span>'}</div></header>
${shot(d.image, d.caption, "lead")}</section><section>
<div class="plaything"><button class="toy ${d.toy}" aria-label="${d.hint}"><img src="${d.key === "fitcheck" ? "assets/home/fitcheck.png" : "assets/detail/" + d.key + ".webp"}" alt=""></button><span class="hint">${d.hint}</span></div>
<div><h2>${d.heading}</h2><p>${d.body}</p>${d.extra || ""}</div>
${d.detail ? shot(d.detail, d.sub, d.style === "sheep" ? "cards" : "") : ""}
${d.after ? "<div><h2>" + d.after + "</h2><p>" + d.afterbody + "</p></div>" : ""}</section></article>`;
  document.querySelector(".toy").onclick = ({ currentTarget: b }) => {
    const im = b.firstElementChild;
    if (d.toy === "album") {
      const play = im.src.endsWith(".png");
      im.src = play ? "assets/home/fitcheck.gif" : "assets/home/fitcheck.png";
      b.setAttribute("aria-pressed", String(play));
      document.querySelector(".hint").textContent = play ? "Pause" : "Flip through the closet";
      return;
    }
    im.style.transformOrigin = "center";
    const keys = {
      coat: ["none", "rotate(17deg)", "rotate(-12deg)", "rotate(6deg)", "rotate(-2deg)", "none"],
      lamb: [
        "none",
        "scale(1.1,.87) translateY(6%)",
        "translateY(-23%) rotate(9deg)",
        "translateY(3%) scale(1.07,.94)",
        "none",
      ],
      plane: [
        "none",
        "translate(9%,-9%) rotate(-12deg)",
        "translate(20%,-20%) rotate(-19deg)",
        "translate(8%,1%) rotate(5deg)",
        "none",
      ],
    };
    im.getAnimations().forEach((a) => a.cancel());
    im.animate(
      matchMedia("(prefers-reduced-motion: reduce)").matches
        ? [{ opacity: 0.6 }, { opacity: 1 }]
        : keys[d.toy].map((transform) => ({ transform, easing: "ease-in-out" })),
      { duration: 850 },
    );
  };
  document.querySelectorAll(".pic").forEach(
    (b) =>
      (b.onclick = () => {
        const im = dialog.querySelector("img");
        im.src = b.firstChild.src;
        im.alt = b.firstChild.alt;
        dialog.showModal();
      }),
  );
  scrollTo(0, 0);
}
dialog.onclick = () => dialog.close();
const back = document.querySelector(".back");
back.addEventListener("click", (event) => {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.metaKey ||
    matchMedia("(prefers-reduced-motion:reduce)").matches
  )
    return;
  event.preventDefault();
  main
    .animate(
      [
        { opacity: 1, transform: "translateX(0)" },
        { opacity: 0, transform: "translateX(18vw)" },
      ],
      { duration: 320, easing: "cubic-bezier(.65,0,.35,1)" },
    )
    .finished.then(() => (location.href = back.href));
});
addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !dialog.open && !event.repeat) back.click();
});
window.onhashchange = () => {
  dialog.close();
  display();
};
display();
