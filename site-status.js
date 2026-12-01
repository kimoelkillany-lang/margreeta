// Website ordering on/off switch.
//   false = ordering is CLOSED: visitors see the "temporarily closed" message, "Add to order" and the cart are switched off.
//   true  = ordering is OPEN (normal, still subject to the working hours below).
// To reopen: change false to true, save, and publish.
window.MARGREETA_ORDERING_OPEN = true;

// Daily working hours (Cairo time). Ordering is only allowed from MARGREETA_OPEN_HOUR
// up to (not including) MARGREETA_CLOSE_HOUR; outside this window visitors see a
// message with these hours, same as the manual switch above.
window.MARGREETA_OPEN_HOUR = 15;  // 3 PM
window.MARGREETA_CLOSE_HOUR = 23; // 11 PM

window.isMargreetaWithinWorkingHours = function () {
  var hour = parseInt(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }), 10);
  return hour >= window.MARGREETA_OPEN_HOUR && hour < window.MARGREETA_CLOSE_HOUR;
};

window.isMargreetaOrderingClosed = function () {
  return window.MARGREETA_ORDERING_OPEN === false || !window.isMargreetaWithinWorkingHours();
};

