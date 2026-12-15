// =============================================================
// Renderiza una ventana directamente en <body> para que su fondo
// cubra toda la pantalla (incluidas la barra superior e inferior).
// =============================================================
import React from 'react';
import { createPortal } from 'react-dom';

export const ModalPortal: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  createPortal(children, document.body);
