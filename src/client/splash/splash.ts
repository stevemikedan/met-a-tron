import { navigateTo, context, requestExpandedMode } from "@devvit/web/client";

const startButton = document.getElementById(
  "start-button"
) as HTMLButtonElement;

startButton.addEventListener("click", (e) => {
  requestExpandedMode(e, "game");
});

const titleElement = document.getElementById("title") as HTMLHeadingElement;
const descriptionElement = document.getElementById("description") as HTMLParagraphElement;

function init() {
  const username = context.username ?? "user";
  titleElement.textContent = `Welcome to ReddiTron, ${username}! 🎮`;
  descriptionElement.innerHTML = `
    <strong>Lightcycle Arena</strong><br/>
    Race against AI opponents or challenge friends in this classic Tron-style game.
    Avoid walls and trails to be the last one standing!
  `;
}

init();