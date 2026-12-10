import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { BandProvider } from './context/BandContext.jsx';
import './styles.css';
import './styles/refinements.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <BandProvider>
        <App />
      </BandProvider>
    </AuthProvider>
  </React.StrictMode>
);
