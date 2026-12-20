import { describe, it, expect } from 'vitest';
import { predictCategory } from '../categoryPredictor';

describe('categoryPredictor Service', () => {
  it('predicts mercado for supermarket related words', () => {
    expect(predictCategory('Mercado Carulla')).toBe('mercado');
    expect(predictCategory('Supermercado Exito')).toBe('mercado');
    expect(predictCategory('Tienda D1 leche y huevos')).toBe('mercado');
  });

  it('predicts restaurante for restaurant/food phrases', () => {
    expect(predictCategory('Almuerzo ejecutivo')).toBe('restaurante');
    expect(predictCategory('Hamburguesa El Corral')).toBe('comida_rapida');
    expect(predictCategory('Cena de sushi')).toBe('restaurante');
  });

  it('predicts gasolina for gas station brands and fuel terms', () => {
    expect(predictCategory('Tanqueo Terpel')).toBe('gasolina');
    expect(predictCategory('Gasolina Primax')).toBe('gasolina');
  });

  it('predicts apps for transport apps', () => {
    expect(predictCategory('Viaje Uber')).toBe('apps');
    expect(predictCategory('Carrera Didi')).toBe('apps');
  });

  it('predicts suscripciones for streaming and subscription terms', () => {
    expect(predictCategory('Netflix mensual')).toBe('suscripciones');
    expect(predictCategory('Spotify Premium')).toBe('suscripciones');
  });

  it('returns null or undefined for empty or unrecognized concept', () => {
    expect(predictCategory('')).toBeNull();
    expect(predictCategory('   ')).toBeNull();
    expect(predictCategory('xyzqwerty123')).toBeNull();
  });

  // ---- Detector ampliado ----
  it('prefiere la palabra específica sobre la genérica', () => {
    expect(predictCategory('Pago arriendo diciembre')).toBe('arriendo');
    expect(predictCategory('Pago administración conjunto')).toBe('administracion');
    expect(predictCategory('Cuota tarjeta Visa')).toBe('tarjeta');
  });

  it('reconoce plurales y diminutivos', () => {
    expect(predictCategory('Llantas nuevas')).toBe('mantenimiento');
    expect(predictCategory('Mercadito del barrio')).toBe('mercado');
    expect(predictCategory('Cervezas con amigos')).toBe('licores');
  });

  it('cubre las nuevas categorías', () => {
    expect(predictCategory('Drogueria acetaminofen')).toBe('farmacia');
    expect(predictCategory('Corte de pelo barberia')).toBe('peluqueria');
    expect(predictCategory('Peaje autopista norte')).toBe('peajes');
    expect(predictCategory('SOAT moto')).toBe('seguro_vehiculo');
    expect(predictCategory('Smart Fit mensualidad')).toBe('gimnasio');
    expect(predictCategory('Hotel en Cartagena')).toBe('hospedaje');
    expect(predictCategory('Tenis Adidas')).toBe('calzado');
    expect(predictCategory('Pañales bebe')).toBe('hijos');
    expect(predictCategory('Predial casa')).toBe('impuestos');
    expect(predictCategory('Cuota de manejo banco')).toBe('comisiones');
    expect(predictCategory('Pizza Domino')).toBe('comida_rapida');
    expect(predictCategory('Plan celular Claro')).toBe('celular');
    expect(predictCategory('ChatGPT Plus')).toBe('software');
  });

  it('respeta el tipo de registro', () => {
    expect(predictCategory('Salario quincena', { kind: 'income' })).toBe('salario');
    expect(predictCategory('Mercado Exito', { kind: 'income' })).toBeNull();
    expect(predictCategory('Pago', { kind: 'expense' })).toBeNull();
  });

  it('aprende del historial del usuario', () => {
    const history = [{ name: 'Donde Pepe', icon: 'restaurante' }, { name: 'Donde Pepe', icon: 'restaurante' }];
    expect(predictCategory('donde pepe', { kind: 'expense', history })).toBe('restaurante');
    expect(predictCategory('Donde', { kind: 'expense', history })).toBe('restaurante');
  });
});
