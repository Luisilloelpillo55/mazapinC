import React from 'react';

export const NotificationMessage = ({ message, type }) => {
  if (!message) return null;

  return (
    <div className={`notification-message ${type || 'info'}`} role="status">
      {message}
    </div>
  );
};
