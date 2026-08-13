/**
 * Status
 * A simple status bar that shows the current connection state.
 */
export default function Status({ status }) {
  return (
    <div className="status">
      Status: <span className="status-text">{status}</span>
    </div>
  );
}
