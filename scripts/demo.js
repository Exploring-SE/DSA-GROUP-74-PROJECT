const eventDetails = {
  name: "Summer Music Festival",
  capacity: 2,
  ticketsSold: 0,
};

const waitlist = [];
let nextWaitlistPosition = 0;

function bookTickets(attendeeName, numberOfTickets) {
  const availableTickets = eventDetails.capacity - eventDetails.ticketsSold;

  if (numberOfTickets > availableTickets) {
    console.log(`Booking refused for ${attendeeName}: the event is sold out.`);
    return null;
  }

  const booking = {
    attendeeName,
    numberOfTickets,
    cancelled: false,
  };

  eventDetails.ticketsSold += numberOfTickets;
  console.log(`Booking confirmed for ${attendeeName}.`);
  return booking;
}

function joinWaitlist(attendeeName) {
  waitlist.push(attendeeName);
  console.log(`${attendeeName} joined the waitlist.`);
}

function takeNextWaitlistPerson() {
  if (nextWaitlistPosition >= waitlist.length) {
    return null;
  }

  const attendeeName = waitlist[nextWaitlistPosition];
  nextWaitlistPosition += 1;
  return attendeeName;
}

function cancelBooking(booking) {
  if (booking === null || booking.cancelled) {
    throw new Error("Cannot cancel this booking.");
  }

  booking.cancelled = true;
  eventDetails.ticketsSold -= booking.numberOfTickets;
  console.log(`Booking cancelled for ${booking.attendeeName}.`);
}

console.log(`Event: ${eventDetails.name}`);

const firstBooking = bookTickets("Abdulquadri", 1);
bookTickets("Grace", 1);
console.log(`Tickets sold: ${eventDetails.ticketsSold}/${eventDetails.capacity}`);

joinWaitlist("Favour");
joinWaitlist("Isaac");

cancelBooking(firstBooking);
console.log(`Tickets now available: ${eventDetails.capacity - eventDetails.ticketsSold}`);

const nextAttendee = takeNextWaitlistPerson();
if (nextAttendee === null) {
  console.log("No one is waiting for the available ticket.");
} else {
  const waitlistBooking = bookTickets(nextAttendee, 1);
  if (waitlistBooking === null) {
    throw new Error(`Could not book a ticket for ${nextAttendee}.`);
  }

  console.log(`${nextAttendee} left the waitlist and received a ticket.`);
}

const personStillWaiting = waitlist[nextWaitlistPosition];
if (personStillWaiting !== undefined) {
  console.log(`${personStillWaiting} is now next in line.`);
}