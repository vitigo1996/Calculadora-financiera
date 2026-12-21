import { describe, it, expect } from 'vitest';
import { interpretarRegistro, interpretarMejor, vocabularioDictado, aprenderDeCorreccion, RegistroInterpretado } from '../registroVoz';
import { sinRepeticiones } from '../dictadoService';
import { AppFinanceData } from '../../models/finance';
import { initialFinanceData } from '../defaultData';

// Datos de ejemplo: cuentas, portafolio, tarjetas, deudas y presupuesto
const data: AppFinanceData = {
  ...initialFinanceData,
  billeteraItems: [
    { id: 'b1', nombre: 'Bancolombia', moneda: 'COP', saldo: 2000000 },
    { id: 'b2', nombre: 'Nequi', moneda: 'COP', saldo: 300000 },
    { id: 'b3', nombre: 'Efectivo', moneda: 'COP', saldo: 100000 },
    { id: 'b4', nombre: 'Daviplata', moneda: 'COP', saldo: 50000 },
  ],
  portfolioItems: [
    { id: 'p1', nombre: 'CDT Davivienda', moneda: 'COP', saldo: 5000000 },
    { id: 'p2', nombre: 'Acciones', moneda: 'USD', saldo: 1000 },
  ],
  creditCards: [
    { id: 'c1', name: 'Visa Bancolombia', creditLimit: 5000000, purchases: [{ id: 'x', concept: 'Compra', amount: 800000 }] },
    { id: 'c2', name: 'Mastercard Falabella', creditLimit: 3000000, purchases: [] },
  ],
  deudaItems: [
    { id: 'd1', nombre: 'Préstamo Juan', monto: 600000, moneda: 'COP', tipo: 'por_pagar' },
    { id: 'd2', nombre: 'Crédito banco', monto: 4200000, moneda: 'COP', tipo: 'por_pagar' },
    { id: 'd3', nombre: 'Carlos', monto: 250000, moneda: 'COP', tipo: 'por_cobrar' },
  ],
  housingExpenses: [
    { id: 'h1', name: 'Arriendo', totalAmount: 1650000 },
    { id: 'h2', name: 'Servicios', totalAmount: 285000 },
  ],
  obligations: [
    { id: 'o1', name: 'Crédito carro', totalAmount: 1123456 },
  ],
};

const r = (frase: string) => interpretarRegistro(frase, data);

describe('registroVoz: concepto con la palabra clave', () => {
  it('deja solo la palabra que identifica el gasto o ingreso', () => {
    expect(r('me gasté 120 mil en unos zapatos para mi hijo en el centro comercial').concepto).toBe('Zapatos');
    expect(r('pagué el recibo de la luz por 95 mil con Bancolombia').concepto).toBe('Luz');
    expect(r('compré medicamentos en la droguería por 40 mil').concepto).toBe('Medicamentos');
    expect(r('pagué 15 mil de taxi para ir al trabajo').concepto).toBe('Taxi');
    expect(r('pagué la suscripción de Netflix de 45 mil').concepto).toBe('Netflix');
    expect(r('compré un regalo de cumpleaños para mi mamá por 150 mil').concepto).toBe('Regalo');
    expect(r('recibí 200 mil de una venta de ropa').concepto).toBe('Venta');
    expect(r('almorcé con mis compañeros y gasté 35 mil').concepto).toBe('Almuerzo');
    expect(r('me tomé unas cervezas con los amigos 60 mil').concepto).toBe('Cervezas');
    // "unas" (artículo) no es "uñas"
    expect(r('me tomé unas cervezas con los amigos 60 mil').categoria).toBe('licores');
  });
  it('los conceptos armados (transferencias, deudas) quedan completos', () => {
    expect(r('pasé 100 mil de Bancolombia a Nequi').concepto).toBe('Transferencia a Nequi');
  });
});

describe('registroVoz: montos', () => {
  it.each([
    ['gasté 150000 en mercado', 150000],
    ['gasté 150.000 en mercado', 150000],
    ['gasté $150,000 en mercado', 150000],
    ['gasté 150 mil en mercado', 150000],
    ['gasté ciento cincuenta mil en mercado', 150000],
    ['almuerzo de 25 mil', 25000],
    ['almuerzo de veinticinco mil pesos', 25000],
    ['compré un celular de 1,5 millones', 1500000],
    ['compré un celular de 1.5 millones', 1500000],
    ['compré un celular de un millón quinientos mil', 1500000],
    ['compré un celular de un millón quinientos', 1500000],
    ['compré un celular de millón y medio', 1500000],
    ['pagué medio millón de arriendo', 500000],
    ['mercado de 20 lucas', 20000],
    ['me pagaron 2 palos', 2000000],
    ['taxi de 12k', 12000],
    ['taxi por doce mil quinientos', 12500],
    ['gasolina de treinta y cinco mil', 35000],
    ['me pagaron 3 millones 200 mil de salario', 3200000],
    ['me pagaron dos millones trescientos cincuenta mil', 2350000],
  ])('"%s" → %d', (frase, monto) => {
    expect(r(frase).monto).toBe(monto);
  });

  it('las cuotas no se confunden con el monto', () => {
    const x = r('compré un televisor de 2 millones con la visa a 12 cuotas');
    expect(x.monto).toBe(2000000);
    expect(x.cuotas).toBe(12);
    expect(x.origen).toBe('tarjeta:c1');
  });

  it('el signo $ que escribe el transcriptor no queda en el concepto', () => {
    const x = r('Compré mercado por $80.000 en Nequi.');
    expect(x.monto).toBe(80000);
    expect(x.concepto).not.toContain('$');
  });
});

describe('registroVoz: gastos', () => {
  it('gasto normal desde una cuenta, con distintas formas de decirlo', () => {
    for (const frase of [
      'pagué 80 mil de mercado desde Nequi',
      'mercado 80 mil con nequi',
      'gasté 80000 en el mercado, lo pagué con Nequi',
      'compre mercado por ochenta mil de neki',
      'ochenta mil pesos de mercado desde mi cuenta nequi',
    ]) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('expense');
      expect(x.monto, frase).toBe(80000);
      expect(x.origen, frase).toBe('billetera:b2');
      expect(x.destinoGasto, frase).toBe('none');
      expect(x.categoria, frase).toBe('mercado');
    }
  });

  it('sin cuenta: usa la primera billetera', () => {
    const x = r('almuerzo 25 mil');
    expect(x.tipo).toBe('expense');
    expect(x.origen).toBe('billetera:b1');
    expect(x.concepto).toBe('Almuerzo');
    expect(x.categoria).toBe('restaurante');
  });

  it('el concepto queda limpio', () => {
    expect(r('pagué 45 mil de gasolina en Terpel desde Bancolombia').concepto).toBe('Terpel');
    expect(r('compré unos tenis Adidas por 300 mil con efectivo').concepto).toBe('Adidas');
  });

  it('tolera errores de dictado en nombres de cuentas', () => {
    expect(r('pagué 20 mil de taxi con davi plata').origen).toBe('billetera:b4');
    expect(r('pagué 20 mil de taxi desde banco lombia').origen).toBe('billetera:b1');
    expect(r('pagué 20 mil de taxi en efectibo').origen).toBe('billetera:b3');
  });
});

describe('registroVoz: deudas', () => {
  it('abono a una deuda que debo, desde una cuenta', () => {
    for (const frase of [
      'pagué 200 mil de la deuda de Juan desde Nequi',
      'abono de 200 mil al préstamo de Juan con Nequi',
      'le pagué a Juan 200 mil desde nequi',
      'abone 200000 a la deuda juan de neki',
    ]) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('expense');
      expect(x.destinoGasto, frase).toBe('deuda:d1');
      expect(x.origen, frase).toBe('billetera:b2');
      expect(x.monto, frase).toBe(200000);
      expect(x.categoria, frase).toBe('credito');
    }
  });

  it('sin monto: propone el saldo de la deuda', () => {
    const x = r('pagué la deuda de Juan con Bancolombia');
    expect(x.monto).toBe(600000);
    expect(x.concepto).toBe('Abono Préstamo Juan');
  });

  it('deuda con nombre parecido a otra palabra', () => {
    const x = r('abono al crédito del banco 300 mil desde bancolombia');
    expect(x.destinoGasto).toBe('deuda:d2');
    expect(x.origen).toBe('billetera:b1');
  });

  it('me pagaron una deuda que me debían', () => {
    for (const frase of [
      'Carlos me pagó 100 mil a Nequi',
      'me pagó carlos cien mil y me llegó a nequi',
      'recibí 100 mil de Carlos en nequi',
    ]) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('income');
      expect(x.origenIngreso, frase).toBe('deuda:d3');
      expect(x.destinoIngreso, frase).toBe('billetera:b2');
      expect(x.monto, frase).toBe(100000);
      expect(x.categoria, frase).toBe('cobro_prestamo');
    }
  });
});

describe('registroVoz: tarjetas', () => {
  it('pago de la tarjeta desde una cuenta', () => {
    for (const frase of [
      'pagué la visa con bancolombia 500 mil',
      'pago de 500 mil a la tarjeta visa desde bancolombia',
      'abone 500 mil a la visa de bancolombia desde bancolombia',
    ]) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('expense');
      expect(x.destinoGasto, frase).toBe('card:c1');
      expect(x.origen, frase).toBe('billetera:b1');
      expect(x.monto, frase).toBe(500000);
      expect(x.categoria, frase).toBe('tarjeta');
    }
  });

  it('pago de tarjeta sin monto: propone el pago del mes', () => {
    const x = r('pagué la tarjeta mastercard desde nequi');
    expect(x.destinoGasto).toBe('card:c2');
    expect(x.origen).toBe('billetera:b2');
  });

  it('compra con tarjeta', () => {
    for (const frase of [
      'compré ropa por 250 mil con la visa',
      'ropa 250 mil con la tarjeta visa',
      'gasté 250 mil en ropa con la master card',
    ]) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('expense');
      expect(x.origen.startsWith('tarjeta:'), frase).toBe(true);
      expect(x.destinoGasto, frase).toBe('none');
      expect(x.categoria, frase).toBe('ropa');
    }
  });
});

describe('registroVoz: ingresos', () => {
  it('ingresos a una cuenta', () => {
    for (const [frase, cat] of [
      ['me pagaron el salario 3 millones en Bancolombia', 'salario'],
      ['recibí la quincena 1.800.000 en bancolombia', 'salario'],
      ['me consignaron 500 mil de honorarios a bancolombia', 'honorarios'],
      ['me llegó la prima 1 millón a bancolombia', 'prima'],
      ['salario 3 millones bancolombia', 'salario'],
      ['me regalaron 200 mil para mi cumpleaños en bancolombia', 'regalo_recibido'],
    ] as const) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('income');
      expect(x.destinoIngreso, frase).toBe('billetera:b1');
      expect(x.origenIngreso, frase).toBe('general');
      expect(x.categoria, frase).toBe(cat);
    }
  });

  it('ingreso al portafolio', () => {
    const x = r('recibí 80 mil de rendimientos en el CDT');
    expect(x.tipo).toBe('income');
    expect(x.destinoIngreso).toBe('portfolio:p1');
    expect(x.categoria).toBe('rendimientos');
  });

  it('nómina como ingreso aunque diga "pago"', () => {
    const x = r('pago de nómina 2 millones a Bancolombia');
    expect(x.tipo).toBe('income');
    expect(x.categoria).toBe('salario');
  });
});

describe('registroVoz: transferencias', () => {
  it('entre billeteras', () => {
    for (const frase of [
      'pasé 100 mil de Bancolombia a Nequi',
      'transferí cien mil desde bancolombia para nequi',
      'de bancolombia a nequi 100 mil',
      'moví 100000 a nequi desde bancolombia',
    ]) {
      const x = r(frase);
      expect(x.tipo, frase).toBe('transfer');
      expect(x.origen, frase).toBe('billetera:b1');
      expect(x.destinoTransferencia, frase).toBe('billetera:b2');
      expect(x.monto, frase).toBe(100000);
    }
  });

  it('a portafolio: ahorro o inversión', () => {
    const a = r('ahorré 500 mil en el CDT desde bancolombia');
    expect(a.tipo).toBe('transfer');
    expect(a.origen).toBe('billetera:b1');
    expect(a.destinoTransferencia).toBe('portfolio:p1');
    expect(a.categoria).toBe('ahorro');
    const b = r('invertí 200 mil en acciones');
    expect(b.tipo).toBe('transfer');
    expect(b.destinoTransferencia).toBe('portfolio:p2');
    expect(b.categoria).toBe('inversion');
  });

  it('retiro de cajero a efectivo', () => {
    const x = r('saqué 200 mil de bancolombia a efectivo');
    expect(x.tipo).toBe('transfer');
    expect(x.origen).toBe('billetera:b1');
    expect(x.destinoTransferencia).toBe('billetera:b3');
  });
});

describe('registroVoz: presupuesto', () => {
  it('pago del arriendo: toma el valor registrado si no se dice', () => {
    const x = r('pagué el arriendo desde bancolombia');
    expect(x.tipo).toBe('expense');
    expect(x.monto).toBe(1650000);
    expect(x.concepto).toBe('Arriendo');
    expect(x.categoria).toBe('arriendo');
    expect(x.origen).toBe('billetera:b1');
  });

  it('obligación del presupuesto', () => {
    const x = r('pagué la cuota del crédito del carro con bancolombia');
    expect(x.monto).toBe(1123456);
    expect(x.categoria).toBe('credito');
  });
});

describe('registroVoz: categorías por variaciones', () => {
  it.each([
    ['pagué la luz 120 mil', 'energia'],
    ['recibo del agua 60 mil', 'agua'],
    ['pagué el gas 40 mil', 'gas'],
    ['le pagué a la empleada 80 mil', 'servicio_domestico'],
    ['pagué la plata del veterinario 90 mil', 'veterinario'],
    ['compré concentrado para el perro 70 mil', 'mascota'],
    ['tanquié el carro 100 mil', 'gasolina'],
    ['un uber de 15 mil', 'apps'],
    ['pagué netflix 40 mil', 'suscripciones'],
    ['fotomulta 400 mil', 'multas'],
    ['examen de sangre 50 mil', 'examenes'],
    ['matrícula de la universidad 4 millones', 'universidad'],
    ['clases de inglés 300 mil', 'idiomas'],
    ['le mandé a mi mamá 200 mil', 'apoyo_padres'],
    ['cigarrillos 12 mil', 'tabaco'],
    ['perfume 180 mil', 'cosmeticos'],
    ['pagué la planilla de seguridad social 450 mil', 'seguridad_social'],
    ['intereses de la tarjeta 30 mil', 'intereses'],
    ['lavada del carro 25 mil', 'lavado_vehiculo'],
    ['supermercdo exito 90 mil', 'mercado'],
    ['restaurnte 60 mil', 'restaurante'],
  ])('"%s" → %s', (frase, cat) => {
    expect(r(frase).categoria).toBe(cat);
  });
});

describe('registroVoz: préstamos, retiros y ventas', () => {
  it('le presté plata a alguien', () => {
    const x = r('le presté 100 mil a Carlos desde nequi');
    expect(x.tipo).toBe('expense');
    expect(x.origen).toBe('billetera:b2');
    expect(x.concepto).toBe('Préstamo a Carlos');
    expect(x.categoria).toBe('credito');
  });

  it('me prestaron plata', () => {
    const x = r('me prestaron un millón a bancolombia');
    expect(x.tipo).toBe('income');
    expect(x.monto).toBe(1000000);
    expect(x.destinoIngreso).toBe('billetera:b1');
  });

  it('retiro de cajero pasa a la cuenta de efectivo', () => {
    const x = r('retiré 300 mil del cajero de bancolombia');
    expect(x.tipo).toBe('transfer');
    expect(x.origen).toBe('billetera:b1');
    expect(x.destinoTransferencia).toBe('billetera:b3');
  });

  it('venta de un bien y apuesta ganada', () => {
    expect(r('vendí la bicicleta en 400 mil').categoria).toBe('venta_bienes');
    expect(r('gané 50 mil en una apuesta').tipo).toBe('income');
    expect(r('gané 50 mil en una apuesta').categoria).toBe('premios');
  });

  it('la forma de pago no queda en el concepto', () => {
    const x = r('pagué el arriendo de diciembre 1.650.000 por transferencia de bancolombia');
    expect(x.concepto).toBe('Arriendo');
    expect(x.categoria).toBe('arriendo');
    expect(x.monto).toBe(1650000);
  });

  it('una palabra suelta del presupuesto no lo convierte en pago', () => {
    expect(r('tanquié el carro 100 mil').monto).toBe(100000);
  });
});

describe('registroVoz: varias transcripciones', () => {
  it('elige la que mejor se entiende', () => {
    const m = interpretarMejor(['pague 200 de la deuda de juan', 'pagué 200 mil de la deuda de Juan desde Nequi'], data);
    expect(m?.registro.monto).toBe(200000);
    expect(m?.registro.origen).toBe('billetera:b2');
  });
});

describe('vocabularioDictado', () => {
  it('incluye los nombres registrados sin repetir', () => {
    const v = vocabularioDictado(data);
    expect(v).toContain('Bancolombia');
    expect(v).toContain('Visa');
    expect(v.split('Daviplata').length).toBe(2);
    expect(v).toContain('Pagué $50.000 del mercado desde Bancolombia.');
  });
});

describe('registroVoz: transcripciones con errores', () => {
  it('reconoce un verbo mal transcrito al inicio', () => {
    const x = r('Paquete $200.000 de la deuda de Juan desde Nequi.');
    expect(x.tipo).toBe('expense');
    expect(x.destinoGasto).toBe('deuda:d1');
    expect(x.concepto).toBe('Abono Préstamo Juan');
    expect(r('Presivo 80.000 de rendimientos en el CDT Davivienda.').tipo).toBe('income');
  });

  it('otros verbos mal transcritos', () => {
    const pago = r('Paré la Visa con Bancolombia, $500.000.');
    expect(pago.destinoGasto).toBe('card:c1');
    expect(pago.origen).toBe('billetera:b1');
    const retiro = r('Saca $100.000 del cajero de Bancolombia.');
    expect(retiro.tipo).toBe('transfer');
    expect(retiro.destinoTransferencia).toBe('billetera:b3');
  });

  it('"de X desde Y": el origen es el de "desde"', () => {
    const x = r('Mandé $300.000 de Daviplata desde Bancolombia.');
    expect(x.tipo).toBe('transfer');
    expect(x.origen).toBe('billetera:b1');
    expect(x.destinoTransferencia).toBe('billetera:b4');
  });

  it('un sustantivo parecido a un verbo no cambia el tipo', () => {
    expect(r('recibo del agua 60 mil').tipo).toBe('expense');
    expect(r('cobro de la cuota de manejo 25 mil').tipo).toBe('expense');
  });

  it('entiende expresiones coloquiales', () => {
    expect(r('me cobraron 20 mil de cuota de manejo con Bancolombia').tipo).toBe('expense');
    expect(r('me hicieron una transferencia de 150 mil a Nequi').tipo).toBe('income');
    expect(r('se me fueron 40 mil en el almuerzo con Nequi').tipo).toBe('expense');
    expect(r('traspasé 200 mil de Bancolombia a Nequi').tipo).toBe('transfer');
    const t = r('tanqueé el carro 90 mil con efectivo');
    expect(t.categoria).toBe('gasolina');
    expect(t.concepto).toBe('Gasolina');
  });
});

describe('registroVoz: aprende de las correcciones', () => {
  const final = (x: RegistroInterpretado, cambios: Partial<RegistroInterpretado>) => ({
    tipo: x.tipo, origen: x.origen, destinoGasto: x.destinoGasto, origenIngreso: x.origenIngreso,
    destinoIngreso: x.destinoIngreso, destinoTransferencia: x.destinoTransferencia, ...cambios
  });

  it('aprende cómo se transcribió el nombre de una cuenta', () => {
    const frase = 'pagué 30 mil del almuerzo desde Mequis';
    const antes = r(frase);
    expect(antes.origen).toBe('billetera:b1'); // no la reconoció: quedó la cuenta por defecto
    const aprendido = aprenderDeCorreccion(frase, data, antes, final(antes, { origen: 'billetera:b2' }));
    expect(aprendido.alias).toEqual([{ texto: 'mequis', ref: 'billetera:b2' }]);
    // La próxima vez la reconoce, aunque la frase sea distinta
    const despues = interpretarRegistro('gasté 15 mil en un tinto con mequis', data, [], aprendido);
    expect(despues.origen).toBe('billetera:b2');
  });

  it('no aprende un concepto como nombre de cuenta', () => {
    const frase = 'pagué 30 mil del mercado';
    const antes = r(frase);
    const aprendido = aprenderDeCorreccion(frase, data, antes, final(antes, { origen: 'billetera:b2' }));
    expect(aprendido.alias).toEqual([]);
  });

  it('no cambia una cuenta dicha con su nombre exacto', () => {
    const frase = 'pagué 30 mil del almuerzo desde Nequi';
    const antes = r(frase);
    const aprendido = aprenderDeCorreccion(frase, data, antes, final(antes, { origen: 'billetera:b4' }));
    expect(aprendido.alias).toEqual([]);
  });

  it('aprende la palabra con que empieza un tipo de registro corregido', () => {
    const frase = 'Zapeé 50 mil en Nequi';
    const antes = r(frase);
    const aprendido = aprenderDeCorreccion(frase, data, antes, final(antes, { tipo: 'income', destinoIngreso: 'billetera:b2' }));
    expect(aprendido.verbos).toEqual([{ texto: 'zapee', tipo: 'income' }]);
    expect(interpretarRegistro('Zapeé 20 mil en Nequi', data, [], aprendido).tipo).toBe('income');
  });
});

describe('sinRepeticiones', () => {
  it('quita una frase repetida seguida', () => {
    expect(sinRepeticiones('Mandé $300.000 a Daviplata. Mandé $300.000 a Daviplata.')).toBe('Mandé $300.000 a Daviplata.');
    expect(sinRepeticiones('Pagué el agua. Compré pan.')).toBe('Pagué el agua. Compré pan.');
  });
});
