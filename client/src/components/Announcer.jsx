// A hidden status region for things that happen without anything on screen to point at,
// such as "Added egg to your pantry". The region is always on the page, because a screen
// reader only announces changes inside a region it already knew about. Each message is a
// new element (keyed by id), so repeating the same words is announced again.
function Announcer({ message }) {
  return (
    <div role="status" className="sr-only">
      {message && <p key={message.id}>{message.text}</p>}
    </div>
  );
}

export default Announcer;
