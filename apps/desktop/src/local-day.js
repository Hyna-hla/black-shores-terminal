'use strict';

// Calendar keys use local time, including days with a daylight-saving transition.
(function () {
  const keyDay = (time = Date.now()) => {
    const d = new Date(time);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = { keyDay };
  else window.shoreLocalDay = keyDay;
})();
