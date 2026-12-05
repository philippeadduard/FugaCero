import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/atkinson-hyperlegible-next';
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import App from './App.jsx';
import { ProveedorSesion } from './lib/auth.jsx';
import { ProveedorConfig, ProveedorTitulo } from './lib/config.jsx';
import { ProveedorToast } from './components/Ui.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorSesion>
        <ProveedorConfig>
          <ProveedorTitulo>
            <ProveedorToast>
              <App />
            </ProveedorToast>
          </ProveedorTitulo>
        </ProveedorConfig>
      </ProveedorSesion>
    </BrowserRouter>
  </StrictMode>
);
