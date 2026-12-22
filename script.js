import { Runner } from './resources/dino_game/offline.js';

window.addEventListener('load', () => {
  const trexGameContainer = document.querySelector('.trex-game');
  const headerContainer = document.querySelector('.header');
  const autoJumpContainer = document.querySelector('.auto-jump-box');
  const autoJumpCheckbox = document.getElementById('auto-jump-checkbox');

  // Slice the exact standing T-Rex from the loaded 1x sprite sheet for the tab icon
  const spriteImg = document.getElementById('offline-resources-1x');
  if (spriteImg && spriteImg.complete) {
    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = 48;
    iconCanvas.height = 48;
    const ctx = iconCanvas.getContext('2d');
    ctx.drawImage(spriteImg, 848, 2, 44, 47, 2, 0, 44, 47);

    const favicon = document.createElement('link');
    favicon.rel = 'icon';
    favicon.type = 'image/png';
    favicon.href = iconCanvas.toDataURL('image/png');
    document.head.appendChild(favicon);
  }

  const runner = new Runner(trexGameContainer);
  window.runner = runner;

  // Prevent Chromium's Runner from pausing when Firefox loses focus or switches Hyprland workspaces
  runner.onVisibilityChange = function () {};
  window.onblur = null;
  window.addEventListener('blur', (e) => e.stopImmediatePropagation(), true);
  document.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);

  // Keep the game loop ticking when Firefox throttles requestAnimationFrame in hidden tabs/workspaces
  let bgInterval = null;
  function syncBackgroundLoop() {
    if (document.hidden || !document.hasFocus()) {
      if (!bgInterval && runner.activated && !runner.crashed) {
        bgInterval = setInterval(() => {
          if (runner.activated && !runner.crashed) {
            runner.raqPending = false;
            runner.update();
          }
        }, 16);
      }
    } else if (bgInterval) {
      clearInterval(bgInterval);
      bgInterval = null;
    }
  }
  window.addEventListener('blur', syncBackgroundLoop);
  window.addEventListener('focus', syncBackgroundLoop);
  document.addEventListener('visibilitychange', syncBackgroundLoop);

  const originalGameOver = runner.gameOver.bind(runner);
  let isFullscreen = false;

  function setImmortality(enabled) {
    if (enabled) {
      runner.gameOver = function () {};
    } else {
      runner.gameOver = originalGameOver;
    }
  }

  function sendKey(type, key, code, keyCode) {
    const evt = new KeyboardEvent(type, {
      key: key,
      code: code,
      keyCode: keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(evt, 'keyCode', { get: () => keyCode });
    Object.defineProperty(evt, 'which', { get: () => keyCode });
    document.dispatchEvent(evt);
  }

  // Toggle Arcade fullscreen mode on 'F'
  document.addEventListener('keydown', (event) => {
    if (event.key === 'f' || event.key === 'F') {
      isFullscreen = !isFullscreen;

      if (isFullscreen) {
        runner.setArcadeMode();
        if (headerContainer) headerContainer.style.display = 'none';
        if (autoJumpContainer) autoJumpContainer.style.display = 'none';
      } else {
        document.body.classList.remove('arcade-mode');
        if (runner.containerEl) {
          runner.containerEl.style.width = '';
          runner.containerEl.style.height = '';
          runner.containerEl.style.transform = '';
        }
        if (typeof runner.updateCanvasScaling === 'function') {
          runner.updateCanvasScaling();
        }
        if (headerContainer) headerContainer.style.display = '';
        if (autoJumpContainer) autoJumpContainer.style.display = '';
      }
    }
  });

  // Hook directly into the game's frame update loop
  const originalUpdate = runner.update.bind(runner);
  runner.update = function () {
    originalUpdate();

    if (!autoJumpCheckbox || !autoJumpCheckbox.checked) return;
    if (!runner.activated || runner.crashed) return;

    const obstacles = runner.horizon && runner.horizon.obstacles;
    const tRex = runner.tRex;
    if (!obstacles || obstacles.length === 0 || !tRex) return;

    const obstacle = obstacles.find(
      (obs) => obs.xPos + obs.width > tRex.xPos
    );
    if (!obstacle) {
      if (tRex.ducking) sendKey('keyup', 'ArrowDown', 'ArrowDown', 40);
      return;
    }

    const distance = obstacle.xPos - tRex.xPos;
    const jumpDistance = runner.currentSpeed * 11.5 + 32;

    if (distance <= jumpDistance && distance > -obstacle.width) {
      const isHighOrMidPtero =
        obstacle.typeConfig &&
        obstacle.typeConfig.type === 'PTERODACTYL' &&
        obstacle.yPos <= 75;

      if (isHighOrMidPtero) {
        if (!tRex.ducking) {
          sendKey('keydown', 'ArrowDown', 'ArrowDown', 40);
        }
      } else {
        if (tRex.ducking) {
          sendKey('keyup', 'ArrowDown', 'ArrowDown', 40);
        }
        if (!tRex.jumping) {
          const holdMs = Math.max(85, 210 - runner.currentSpeed * 10);
          sendKey('keydown', ' ', 'Space', 32);
          setTimeout(() => sendKey('keyup', ' ', 'Space', 32), holdMs);
        }
      }
    } else if (tRex.ducking) {
      sendKey('keyup', 'ArrowDown', 'ArrowDown', 40);
    }
  };

  if (autoJumpCheckbox) {
    autoJumpCheckbox.addEventListener('change', function () {
      this.blur();
      setImmortality(this.checked);

      if (this.checked) {
        if (!runner.activated || runner.crashed) {
          sendKey('keydown', ' ', 'Space', 32);
          setTimeout(() => sendKey('keyup', ' ', 'Space', 32), 100);
        }
      } else if (runner.tRex && runner.tRex.ducking) {
        sendKey('keyup', 'ArrowDown', 'ArrowDown', 40);
      }
    });
  }
});

