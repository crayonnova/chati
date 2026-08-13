/**
 * UsersList
 * Displays the list of online users.
 * Clicking a user initiates a WebRTC call via the parent's onUserClick callback.
 */
export default function UsersList({ users, onUserClick }) {
  if (!users.length) {
    return (
      <div className="users-section">
        <h3>Online Users</h3>
        <ul className="users-list">
          <li className="no-users">No users online</li>
        </ul>
      </div>
    );
  }

  return (
    <div className="users-section">
      <h3>Online Users</h3>
      <ul className="users-list">
        {users.map((user) => (
          <li
            key={user.socketId}
            className="user-item"
            onClick={() => onUserClick(user.socketId, user.username)}
          >
            {user.username}
          </li>
        ))}
      </ul>
    </div>
  );
}
