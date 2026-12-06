// Safari can allow pinch gestures even when the viewport sets user-scalable=no.
const touchViewport = window.matchMedia('(pointer: coarse)');
const nonPassive = { capture: true, passive: false };

function preventPinch(event) {
    if (touchViewport.matches && event.cancelable && event.touches.length > 1) {
        event.preventDefault();
    }
}

document.addEventListener('touchstart', preventPinch, nonPassive);
document.addEventListener('touchmove', preventPinch, nonPassive);

for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, event => {
        if (touchViewport.matches && event.cancelable) event.preventDefault();
    }, nonPassive);
}
