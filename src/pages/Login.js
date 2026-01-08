import { useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { useNavigate, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [signupEnabled, setSignupEnabled] = useState(false); // Track toggle from Firestore
  const [resetMessage, setResetMessage] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    const adminId = '5xZHUPB2PDYyaRY5jSgd7TowVaM2';

    const fetchSignupStatus = async () => {
      try {
        const configDocRef = doc(db, 'admin', adminId, 'settings', 'config');
        const configSnap = await getDoc(configDocRef);

        if (configSnap.exists()) {
          const data = configSnap.data();
          setSignupEnabled(data.signupEnabled === true);
        } else {
          console.warn('No config document found for signupEnabled.');
          setSignupEnabled(false);
        }
      } catch (err) {
        console.error('Error fetching signupEnabled:', err);
        setSignupEnabled(false);
      }
    };

    fetchSignupStatus();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    console.log('Attempting login with:', email);

    try {
      await signInWithEmailAndPassword(auth, email, password);
      console.log('Login successful');
      navigate('/'); // Main route that will redirect based on role
    } catch (err) {
      console.error('Login failed:', err);
      setError('Login failed. Check your credentials.');
    }
  };

  const handlePasswordReset = async () => {
    setError('');
    setResetMessage('');
    if (!email) {
      setError('Please enter your email to reset password.');
      return;
    }

    try {
      await sendPasswordResetEmail(auth, email);
      setResetMessage('Password reset email sent. Check your inbox.');
    } catch (err) {
      console.error('Password reset failed:', err);
      setError('Failed to send reset email. Please try again.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-blue-500 via-yellow-300 to-green-400">
      <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-md">
        <h1 className="text-3xl font-bold text-center text-blue-700 mb-6">
          EduFeed RMS
        </h1>
        <h2 className="text-xl text-center font-semibold text-gray-700 mb-4">
          Resource Management System
        </h2>
        <form onSubmit={handleLogin}>
          <input
            className="border border-gray-300 rounded px-4 py-2 w-full mb-3 focus:outline-none focus:ring-2 focus:ring-blue-400"
            type="email"
            value={email}
            placeholder="Email"
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="border border-gray-300 rounded px-4 py-2 w-full mb-3 focus:outline-none focus:ring-2 focus:ring-blue-400"
            type="password"
            value={password}
            placeholder="Password"
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <div className="text-red-600 mb-3 text-sm">{error}</div>}
          {resetMessage && <div className="text-green-600 mb-3 text-sm">{resetMessage}</div>}
          <button
            className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 rounded transition duration-200"
            type="submit"
          >
            Login
          </button>
        </form>

        {/* Forgot Password */}
        <div className="mt-3 text-center">
          <button
            onClick={handlePasswordReset}
            className="text-sm text-blue-600 hover:underline"
          >
            Forgot Password?
          </button>
        </div>

        {/* Show Sign Up button only if signupEnabled is true */}
        {signupEnabled && (
          <div className="mt-4">
            <Link
              to="/signup"
              className="w-full inline-block bg-green-600 hover:bg-green-700 text-white font-medium py-2 rounded transition duration-200 text-center"
            >
              Sign Up
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export default Login;
