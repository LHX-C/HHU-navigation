(function () {
  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function attach(svg) {
    const bounds = { x: 217, y: 141, width: 995, height: 783 };
    const zoomIn = document.getElementById('zoom-in');
    const zoomOut = document.getElementById('zoom-out');
    const fitMap = document.getElementById('fit-map');
    const maxZoom = 4;
    let view = { ...bounds, zoom: 1 };
    let drag = null;
    let suppressClick = false;

    function setView(x, y, zoom) {
      const width = bounds.width / zoom;
      const height = bounds.height / zoom;
      x = clamp(x, bounds.x, bounds.x + bounds.width - width);
      y = clamp(y, bounds.y, bounds.y + bounds.height - height);
      view = { x, y, width, height, zoom };
      svg.setAttribute('viewBox', [x, y, width, height].join(' '));
      svg.classList.toggle('can-pan', zoom > 1);
      zoomIn.disabled = zoom === maxZoom;
      zoomOut.disabled = fitMap.disabled = zoom === 1;
    }

    function zoomBy(factor, x = view.x + view.width / 2, y = view.y + view.height / 2) {
      const zoom = clamp(view.zoom * factor, 1, maxZoom);
      const ratio = view.zoom / zoom;
      setView(x - (x - view.x) * ratio, y - (y - view.y) * ratio, zoom);
    }

    zoomIn.addEventListener('click', () => zoomBy(1.4));
    zoomOut.addEventListener('click', () => zoomBy(1 / 1.4));
    fitMap.addEventListener('click', () => setView(bounds.x, bounds.y, 1));
    svg.addEventListener('wheel', (event) => {
      if (!event.deltaY || drag) return;
      event.preventDefault();
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
      zoomBy(event.deltaY < 0 ? 1.18 : 1 / 1.18, point.x, point.y);
    }, { passive: false });

    svg.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      if (view.zoom === 1) return;
      drag = {
        id: event.pointerId, screenX: event.clientX, screenY: event.clientY,
        x: view.x, y: view.y, scale: svg.getScreenCTM().a
      };
      // Keep a tap on its original building or road even when the pointer is captured.
      event.target.setPointerCapture(event.pointerId);
    });
    svg.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.screenX;
      const dy = event.clientY - drag.screenY;
      if (!suppressClick && Math.hypot(dx, dy) < 5) return;
      suppressClick = true;
      svg.classList.toggle('is-dragging', true);
      setView(drag.x - dx / drag.scale, drag.y - dy / drag.scale, view.zoom);
    });

    function endDrag(event) {
      if (drag?.id !== event.pointerId) return;
      drag = null;
      svg.classList.toggle('is-dragging', false);
    }
    svg.addEventListener('pointerup', endDrag);
    svg.addEventListener('pointercancel', endDrag);
    svg.addEventListener('lostpointercapture', endDrag);
    svg.addEventListener('click', (event) => {
      if (suppressClick && event.detail !== 0) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);

    setView(bounds.x, bounds.y, 1);
  }

  window.CampusNavViewport = { attach };
})();
