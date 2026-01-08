import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import PrivateRoute from './routes/PrivateRoute';
import Login from './pages/Login';
import Signup from './pages/Signup';
import AdminDashboard from './pages/AdminDashboard';
import DistrictDashboard from './pages/DistrictDashboard';
import SchoolDashboard from './pages/SchoolDashboard';
import VerifyStock from './pages/VerifyStock';
import CompareStock from './pages/CompareStock';

// 🆕 Order system pages
import SchoolOrderForm from './pages/SchoolOrderForm';
import DistrictOrdersList from './pages/DistrictOrdersList';
import SchoolConfirmDelivery from './pages/SchoolConfirmDelivery';
import OrderProgress from './pages/OrderProgress'; // School order progress page
import DistrictSupplyDeliveryControl from './pages/DistrictSupplyDeliveryControl'; // <-- Add this import

// 🆕 Messages page
import MessagesPage from './pages/MessagesPage'; // <-- Updated to MessagesPage.js

const RedirectByRole = () => {
  const { userRole, loading } = useAuth();

  if (loading) return <div className="p-4 text-center">Loading...</div>;

  if (userRole === 'admin') return <Navigate to="/admin" replace />;
  if (userRole === 'district') return <Navigate to="/district" replace />;
  if (userRole === 'school') return <Navigate to="/school" replace />;

  return <Navigate to="/login" replace />;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/" element={<RedirectByRole />} />

          {/* Admin dashboard */}
          <Route
            path="/admin"
            element={
              <PrivateRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </PrivateRoute>
            }
          />

          {/* District dashboard */}
          <Route
            path="/district"
            element={
              <PrivateRoute allowedRoles={['district']}>
                <DistrictDashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/district/compare-stock"
            element={
              <PrivateRoute allowedRoles={['district']}>
                <CompareStock />
              </PrivateRoute>
            }
          />

          {/* 🆕 District order management */}
          <Route
            path="/district/orders"
            element={
              <PrivateRoute allowedRoles={['district']}>
                <DistrictOrdersList />
              </PrivateRoute>
            }
          />

          {/* 🆕 District supply delivery control */}
          <Route
            path="/district/supply-delivery-control"
            element={
              <PrivateRoute allowedRoles={['district']}>
                <DistrictSupplyDeliveryControl />
              </PrivateRoute>
            }
          />

          {/* School dashboard */}
          <Route
            path="/school"
            element={
              <PrivateRoute allowedRoles={['school']}>
                <SchoolDashboard />
              </PrivateRoute>
            }
          />

          {/* 🆕 School makes orders */}
          <Route
            path="/school/order"
            element={
              <PrivateRoute allowedRoles={['school']}>
                <SchoolOrderForm />
              </PrivateRoute>
            }
          />

          {/* 🆕 School confirms delivery */}
          <Route
            path="/school/confirm-delivery"
            element={
              <PrivateRoute allowedRoles={['school']}>
                <SchoolConfirmDelivery />
              </PrivateRoute>
            }
          />

          {/* 🆕 School order progress page */}
          <Route
            path="/school/order-progress"
            element={
              <PrivateRoute allowedRoles={['school']}>
                <OrderProgress />
              </PrivateRoute>
            }
          />

          {/* 🆕 Messages route (accessible by all logged-in roles) */}
          <Route
            path="/messages"
            element={
              <PrivateRoute allowedRoles={['admin', 'district', 'school']}>
                <MessagesPage />
              </PrivateRoute>
            }
          />

          {/* Public route: Field agent stock verification */}
          <Route path="/verify-stock" element={<VerifyStock />} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
