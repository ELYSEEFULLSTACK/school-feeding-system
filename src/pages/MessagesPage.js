import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import MessageList from '../components/messages/MessageList';
import MessageBox from '../components/messages/MessageBox';
import '../styles/messages.css';

const MessagesPage = () => {
  const { user, loading } = useAuth();
  const [selectedUser, setSelectedUser] = useState(null);

  if (loading) {
    return <div className="loading">Loading...</div>;
  }

  if (!user) {
    return <div className="not-logged-in">Please log in to access messages.</div>;
  }

  return (
    <div className="messages-page" style={{ display: 'flex', height: '100vh' }}>
      {/* Left panel: User list */}
      <div
        className="messages-userlist"
        style={{ width: '30%', borderRight: '1px solid #ddd', overflowY: 'auto' }}
      >
        <h3 style={{ textAlign: 'center' }}>Select User to Chat</h3>
        <MessageList onSelectUser={setSelectedUser} selectedUser={selectedUser} />
      </div>

      {/* Right panel: Chat box */}
      <div className="messages-chatbox" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {selectedUser ? (
          <MessageBox recipientId={selectedUser.id} recipientName={selectedUser.name} />
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#777',
              fontSize: '1.2rem',
              fontWeight: '500',
            }}
          >
            Select a user to start messaging
          </div>
        )}
      </div>
    </div>
  );
};

export default MessagesPage;
