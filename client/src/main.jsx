import { FavoritesProvider } from './context/FavoritesContext'
import FavoritesPage from './pages/FavoritesPage'
import './styles/community.css'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router'
import ProductsPage from './pages/ProductsPage'
import ProductDetailsPage from './pages/ProductDetailsPage'
import SellerProductsPage from './pages/SellerProductsPage'
import ProductFormPage from './pages/ProductFormPage'
import './styles/catalog.css'
import Layout from './components/Layout'
import { CartProvider } from './context/CartContext'
import CartPage from './pages/CartPage'
import CheckoutPage from './pages/CheckoutPage'
import OrdersPage from './pages/OrdersPage'
import OrderDetailsPage from './pages/OrderDetailsPage'
import './styles/orders.css'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ProfilePage from './pages/ProfilePage'
import HomePage from './pages/HomePage'
import NotFoundPage from './pages/NotFoundPage'
import './styles/main.css'

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <CartProvider>
        <FavoritesProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="produtos" element={<ProductsPage />} />
              <Route path="produtos/:id" element={<ProductDetailsPage />} />
              <Route element={<ProtectedRoute role="buyer" />}>
                <Route path="favoritos" element={<FavoritesPage />} />
                <Route path="carrinho" element={<CartPage />} />
                <Route path="checkout" element={<CheckoutPage />} />
                <Route path="encomendas" element={<OrdersPage />} />
                <Route path="encomendas/:id" element={<OrderDetailsPage />} />
                <Route path="encomendas/:id/confirmada" element={<OrderDetailsPage success />} />
              </Route>
              <Route element={<ProtectedRoute role="seller" />}>
                <Route path="vendedor/encomendas" element={<OrdersPage seller />} />
                <Route path="vendedor/encomendas/:id" element={<OrderDetailsPage seller />} />
                <Route path="vendedor/produtos" element={<SellerProductsPage />} />
                <Route path="vendedor/produtos/novo" element={<ProductFormPage />} />
                <Route path="vendedor/produtos/:id/editar" element={<ProductFormPage />} />
              </Route>
              <Route path="entrar" element={<LoginPage />} />
              <Route path="criar-conta" element={<RegisterPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="perfil" element={<ProfilePage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </FavoritesProvider>
      </CartProvider>
    </AuthProvider>
  </BrowserRouter>,
)
