// The server decides whether an answer was in time. This script only shows the
// countdown and sends the form when the time runs out.
const timer = document.querySelector('.timer');
const form = document.querySelector('.answer-form');

if (timer && form) {
  const total = Number(timer.dataset.seconds) * 1000;
  // The server sends the time left rather than a clock time, so a wrong clock on the
  // player's computer does not matter.
  const endsAt = performance.now() + Number(timer.dataset.remaining);
  const left = timer.querySelector('.timer-left');
  const bar = timer.querySelector('.timer-bar span');
  let sent = false;

  form.addEventListener('submit', () => {
    sent = true;
    form.querySelector('button').disabled = true;
  });

  const tick = () => {
    const ms = Math.max(0, endsAt - performance.now());
    left.textContent = Math.ceil(ms / 1000);
    bar.style.width = `${(ms / total) * 100}%`;
    timer.classList.toggle('low', ms <= 5000);
    if (ms === 0) {
      clearInterval(loop);
      // form.submit() skips the "pick an answer" check, so an empty answer is sent.
      if (!sent) {
        sent = true;
        form.submit();
      }
    }
  };
  const loop = setInterval(tick, 200);
  tick();
}
