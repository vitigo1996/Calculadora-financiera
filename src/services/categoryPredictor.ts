// =============================================================
// Detector inteligente de categorías
// Asigna una categoría a partir del concepto escrito por el usuario.
//  1. Aprende del historial: si ya registraste un concepto igual o
//     parecido, reutiliza la categoría que usaste.
//  2. Puntúa cada categoría por palabras clave (frases > palabras >
//     raíces/plurales/diminutivos) y elige la de mayor puntaje.
//     Tolera errores de una o dos letras y sonidos parecidos.
//  3. Respeta el tipo de registro: un ingreso solo recibe categorías
//     de ingreso.
// =============================================================
import { parecido } from './textoDifuso';

type MovementKind = 'expense' | 'income' | 'transfer';

interface CategoryRule {
  categoryId: string;
  keywords: string[];
}

// Palabras genéricas: suman poco para no ganarle a una más específica
// (p. ej. "pago arriendo" → arriendo, no pago).
const GENERIC_WORDS = new Set([
  'pago', 'pagos', 'compra', 'compras', 'servicio', 'servicios', 'cuota', 'abono',
  'tienda', 'super', 'comida', 'pedido', 'factura', 'recibo', 'mensualidad', 'plan',
  'moto', 'carro', 'vehiculo', 'banco', 'casa'
]);

// Reglas por categoría (los ids coinciden con el catálogo de IconPicker)
const CATEGORY_RULES: CategoryRule[] = [
  // ---------- Alimentación ----------
  { categoryId: 'mercado', keywords: [
    'mercado', 'supermercado', 'super', 'exito', 'jumbo', 'carulla', 'olimpica', 'd1', 'tiendas d1',
    'ara', 'isimo', 'makro', 'pricesmart', 'metro supermercado', 'colsubsidio', 'surtimax', 'euro',
    'viveres', 'despensa', 'frutas', 'verduras', 'fruver', 'carniceria', 'huevos', 'leche', 'carne',
    'pollo crudo', 'pescado', 'abarrotes', 'tienda', 'minimercado', 'plaza de mercado', 'granos', 'arroz'
  ] },
  { categoryId: 'restaurante', keywords: [
    'restaurante', 'almuerzo', 'cena', 'desayuno', 'brunch', 'comida', 'corrientazo', 'menu del dia',
    'ejecutivo', 'asado', 'parrilla', 'picada', 'sushi', 'ramen', 'wok', 'pasta', 'mariscos',
    'bandeja paisa', 'sancocho', 'ajiaco', 'cevicheria', 'buffet', 'crepes', 'andres carne de res'
  ] },
  { categoryId: 'comida_rapida', keywords: [
    'comida rapida', 'hamburguesa', 'burger', 'pizza', 'pizzeria', 'perro caliente', 'hot dog',
    'salchipapa', 'tacos', 'burrito', 'empanada', 'arepa', 'chuzo', 'pollo frito', 'alitas',
    'mcdonalds', 'kfc', 'subway', 'corral', 'frisby', 'presto', 'jeno', 'domino', 'papa johns',
    'sandwich', 'sanduche', 'qbano', 'kokoriko', 'little caesars', 'burger king'
  ] },
  { categoryId: 'bebidas', keywords: [
    'cafe', 'cafeteria', 'tinto', 'capuchino', 'latte', 'starbucks', 'juan valdez', 'tostao', 'oma',
    'jugo', 'batido', 'smoothie', 'gaseosa', 'agua embotellada', 'botella de agua', 'aromatica',
    'bebida', 'refresco', 'limonada', 'malteada'
  ] },
  { categoryId: 'licores', keywords: [
    'cerveza', 'birra', 'pola', 'licor', 'licores', 'trago', 'tragos', 'aguardiente', 'ron', 'whisky',
    'vodka', 'tequila', 'vino', 'coctel', 'cocteles', 'bar', 'pub', 'cerveceria', 'licorera', 'bbc'
  ] },
  { categoryId: 'panaderia', keywords: [
    'panaderia', 'pan', 'pasteleria', 'torta', 'ponque', 'postre', 'postres', 'buñuelo', 'pandebono',
    'croissant', 'galletas', 'reposteria', 'helado', 'heladeria', 'crepes y waffles', 'waffles'
  ] },
  { categoryId: 'snacks', keywords: [
    'mecato', 'snack', 'snacks', 'dulces', 'golosinas', 'chocolate', 'chocolatina', 'papas', 'paquete',
    'chicle', 'confiteria', 'onces', 'merienda'
  ] },
  { categoryId: 'domicilio', keywords: [
    'domicilio', 'domicilios', 'rappi', 'pedidosya', 'ifood', 'didi food', 'ubereats', 'uber eats',
    'delivery', 'pedido', 'a domicilio'
  ] },

  // ---------- Hogar ----------
  { categoryId: 'arriendo', keywords: [
    'arriendo', 'arrendamiento', 'renta', 'alquiler', 'canon', 'inmobiliaria', 'habitacion', 'apartaestudio'
  ] },
  { categoryId: 'hipoteca', keywords: [
    'hipoteca', 'credito hipotecario', 'cuota casa', 'cuota apto', 'cuota apartamento', 'cuota vivienda',
    'leasing habitacional', 'cuota inicial', 'fondo nacional del ahorro'
  ] },
  { categoryId: 'administracion', keywords: [
    'administracion', 'admin', 'cuota de administracion', 'conjunto', 'copropiedad', 'propiedad horizontal', 'edificio'
  ] },
  { categoryId: 'energia', keywords: [
    'energia', 'luz', 'factura de luz', 'recibo de luz', 'recibo de la luz', 'enel', 'codensa', 'air-e',
    'afinia', 'electricaribe', 'celsia', 'electricidad'
  ] },
  { categoryId: 'agua', keywords: [
    'agua', 'factura de agua', 'recibo del agua', 'recibo de agua', 'acueducto', 'alcantarillado',
    'triple a', 'eaab', 'aguas de bogota'
  ] },
  { categoryId: 'gas', keywords: [
    'gas', 'gas natural', 'vanti', 'gases de occidente', 'recibo de gas', 'factura del gas', 'pipeta',
    'cilindro de gas', 'gas propano'
  ] },
  { categoryId: 'servicios', keywords: [
    'servicios publicos', 'servicio', 'servicios', 'epm', 'emcali', 'aseo urbano', 'recibo'
  ] },
  { categoryId: 'internet', keywords: [
    'internet', 'wifi', 'fibra', 'television', 'tv cable', 'cable', 'directv', 'hogar claro', 'etb', 'une'
  ] },
  { categoryId: 'celular', keywords: [
    'celular', 'plan celular', 'plan de datos', 'datos', 'recarga', 'minutos', 'claro', 'tigo', 'movistar',
    'wom', 'virgin', 'telefono', 'linea'
  ] },
  { categoryId: 'servicio_domestico', keywords: [
    'empleada', 'empleada domestica', 'servicio domestico', 'senora del aseo', 'senora que hace el aseo',
    'aseadora', 'dia de aseo', 'planchadora', 'jardinero', 'muchacha del servicio'
  ] },
  { categoryId: 'aseo', keywords: [
    'aseo', 'limpieza', 'detergente', 'jabon de ropa', 'suavizante', 'cloro', 'escoba', 'trapero',
    'papel higienico', 'servilletas', 'bolsas de basura', 'lavaloza', 'lavanderia'
  ] },
  { categoryId: 'muebles', keywords: [
    'mueble', 'muebles', 'sofa', 'cama', 'colchon', 'mesa', 'silla', 'decoracion', 'cortinas', 'sabanas',
    'cojines', 'lampara', 'homecenter', 'ikea', 'tugo', 'jamar', 'menaje', 'ollas', 'vajilla'
  ] },
  { categoryId: 'electrodomesticos', keywords: [
    'electrodomestico', 'electrodomesticos', 'nevera', 'lavadora', 'estufa', 'horno', 'microondas',
    'licuadora', 'freidora', 'airfryer', 'aspiradora', 'ventilador', 'aire acondicionado', 'plancha', 'cafetera'
  ] },
  { categoryId: 'reparaciones', keywords: [
    'reparacion', 'reparaciones', 'arreglo', 'plomero', 'fontanero', 'electricista', 'cerrajero', 'pintura',
    'pintor', 'ferreteria', 'herramienta', 'remodelacion', 'obra', 'materiales', 'cemento'
  ] },
  { categoryId: 'seguridad', keywords: [
    'vigilancia', 'celaduria', 'celador', 'alarma', 'camaras de seguridad', 'monitoreo', 'seguridad privada',
    'vigilante'
  ] },

  // ---------- Transporte ----------
  { categoryId: 'gasolina', keywords: [
    'gasolina', 'combustible', 'tanqueo', 'tanquear', 'tanqueada', 'primax', 'terpel', 'esso', 'mobil',
    'texaco', 'biomax', 'acpm', 'diesel', 'gnv', 'estacion de servicio', 'bomba', 'tanquie', 'tanquee',
    'tanqueamos', 'eche gasolina'
  ] },
  { categoryId: 'publico', keywords: [
    'transporte publico', 'metro', 'transmilenio', 'sitp', 'mio', 'metroplus', 'metrolinea', 'megabus',
    'tranvia', 'cable', 'colectivo', 'pasaje', 'pasajes', 'civica', 'tullave', 'buseta', 'bus', 'transporte'
  ] },
  { categoryId: 'apps', keywords: [
    'uber', 'didi', 'cabify', 'indrive', 'in drive', 'beat', 'taxi', 'taxis', 'picap', 'mototaxi', 'carrera'
  ] },
  { categoryId: 'parqueadero', keywords: [
    'parqueadero', 'parking', 'estacionamiento', 'parqueo', 'valet', 'parquimetro', 'zona azul'
  ] },
  { categoryId: 'peajes', keywords: [
    'peaje', 'peajes', 'flypass', 'tag', 'facilpass', 'autopista'
  ] },
  { categoryId: 'mantenimiento', keywords: [
    'mantenimiento', 'mecanico', 'taller', 'cambio de aceite', 'aceite', 'llanta', 'llantas', 'frenos',
    'repuesto', 'repuestos', 'bateria', 'tecnomecanica', 'revision tecnico', 'alineacion', 'balanceo',
    'moto', 'carro', 'vehiculo'
  ] },
  { categoryId: 'lavado_vehiculo', keywords: [
    'lavado de carro', 'lavado de moto', 'lavado del carro', 'lavado de la moto', 'lavadero', 'lavautos',
    'lavada del carro', 'lavada de la moto', 'car wash', 'polichada', 'brillada'
  ] },
  { categoryId: 'seguro_vehiculo', keywords: [
    'soat', 'seguro del carro', 'seguro de carro', 'seguro de la moto', 'seguro moto', 'seguro vehiculo',
    'poliza vehiculo'
  ] },
  { categoryId: 'impuesto_vehiculo', keywords: [
    'impuesto vehicular', 'impuesto del carro', 'impuesto de la moto', 'impuesto de vehiculo',
    'impuesto vehiculo', 'semaforizacion', 'rodamiento'
  ] },
  { categoryId: 'multas', keywords: [
    'multa', 'multas', 'comparendo', 'comparendos', 'fotomulta', 'infraccion', 'grua', 'patios'
  ] },

  // ---------- Salud y bienestar ----------
  { categoryId: 'salud', keywords: [
    'salud', 'medico', 'doctor', 'doctora', 'cita medica', 'consulta', 'eps', 'sura', 'compensar', 'sanitas',
    'copago', 'especialista'
  ] },
  { categoryId: 'prepagada', keywords: [
    'prepagada', 'medicina prepagada', 'colsanitas', 'plan complementario', 'coomeva prepagada',
    'sura prepagada', 'allianz salud', 'poliza de salud'
  ] },
  { categoryId: 'examenes', keywords: [
    'laboratorio', 'examenes', 'examen', 'examen de sangre', 'examenes medicos', 'radiografia', 'ecografia',
    'resonancia', 'colmedica', 'synlab', 'imagenes diagnosticas'
  ] },
  { categoryId: 'hospital', keywords: [
    'hospital', 'clinica', 'urgencias', 'cirugia', 'hospitalizacion', 'operacion', 'ambulancia',
    'emergencia medica'
  ] },
  { categoryId: 'farmacia', keywords: [
    'farmacia', 'drogueria', 'cruz verde', 'farmatodo', 'drogas la rebaja', 'la rebaja', 'colsubsidio drogueria',
    'medicamento', 'medicamentos', 'medicina', 'pastillas', 'remedio', 'vitaminas', 'acetaminofen', 'ibuprofeno', 'jarabe'
  ] },
  { categoryId: 'odontologia', keywords: [
    'odontologo', 'odontologia', 'dentista', 'dientes', 'ortodoncia', 'brackets', 'limpieza dental', 'calza'
  ] },
  { categoryId: 'optica', keywords: [
    'optica', 'optometra', 'gafas', 'lentes', 'lentes de contacto', 'monturas'
  ] },
  { categoryId: 'gimnasio', keywords: [
    'gimnasio', 'gym', 'smart fit', 'bodytech', 'spinning', 'crossfit', 'yoga', 'pilates', 'entrenador',
    'deporte', 'futbol', 'cancha', 'natacion', 'piscina', 'proteina', 'suplementos'
  ] },
  { categoryId: 'implementos_deportivos', keywords: [
    'implementos deportivos', 'bicicleta', 'balon', 'raqueta', 'guayos', 'tenis deportivos', 'pesas',
    'mancuernas', 'decathlon', 'casco', 'patineta', 'patines', 'sudadera'
  ] },
  { categoryId: 'terapia', keywords: [
    'psicologo', 'psicologa', 'psicologia', 'terapia', 'terapeuta', 'psiquiatra', 'fisioterapia', 'masaje terapeutico'
  ] },

  // ---------- Cuidado personal ----------
  { categoryId: 'peluqueria', keywords: [
    'peluqueria', 'barberia', 'barbero', 'corte de pelo', 'corte de cabello', 'peluquero', 'tinte', 'cepillado', 'keratina'
  ] },
  { categoryId: 'belleza', keywords: [
    'belleza', 'spa', 'manicure', 'pedicure', 'unas', 'depilacion', 'cejas', 'pestanas', 'facial', 'masaje'
  ] },
  { categoryId: 'cuidado_personal', keywords: [
    'cuidado personal', 'aseo personal', 'shampoo', 'champu', 'jabon', 'desodorante', 'crema dental',
    'cepillo de dientes', 'afeitadora', 'cuchillas', 'toallas higienicas', 'panales adulto'
  ] },
  { categoryId: 'cosmeticos', keywords: [
    'cosmeticos', 'perfume', 'perfumes', 'perfumeria', 'maquillaje', 'labial', 'base de maquillaje',
    'skincare', 'cremas', 'crema facial', 'natura', 'esika', 'yanbal', 'avon', 'sephora', 'fragancia',
    'locion'
  ] },

  // ---------- Compras ----------
  { categoryId: 'ropa', keywords: [
    'ropa', 'camisa', 'camiseta', 'pantalon', 'jean', 'jeans', 'vestido', 'falda', 'chaqueta', 'buso',
    'saco', 'blusa', 'ropa interior', 'medias', 'pijama', 'uniforme', 'zara', 'h&m', 'bershka',
    'pull&bear', 'koaj', 'arturo calle', 'studio f', 'stradivarius', 'shein', 'mango', 'tennis tienda'
  ] },
  { categoryId: 'calzado', keywords: [
    'zapatos', 'zapato', 'calzado', 'tenis', 'sneakers', 'botas', 'sandalias', 'chanclas', 'nike', 'adidas',
    'puma', 'bata', 'velez', 'payless', 'crocs'
  ] },
  { categoryId: 'tecnologia', keywords: [
    'tecnologia', 'celular nuevo', 'iphone', 'samsung', 'xiaomi', 'computador', 'portatil', 'laptop',
    'tablet', 'ipad', 'audifonos', 'airpods', 'cargador', 'cable usb', 'mouse', 'teclado', 'monitor',
    'impresora', 'consola', 'smartwatch', 'ktronix', 'alkosto', 'apple store', 'electronica'
  ] },
  { categoryId: 'accesorios', keywords: [
    'accesorios', 'joyeria', 'joya', 'anillo', 'collar', 'aretes', 'pulsera', 'reloj', 'gafas de sol',
    'bolso', 'cartera', 'billetera', 'morral', 'maleta', 'cinturon', 'gorra'
  ] },
  { categoryId: 'regalos', keywords: [
    'regalo', 'regalos', 'detalle', 'detalles', 'obsequio', 'flores', 'ramo', 'sorpresa', 'amigo secreto'
  ] },
  { categoryId: 'online', keywords: [
    'amazon', 'aliexpress', 'mercadolibre', 'mercado libre', 'temu', 'ebay', 'compra online',
    'compra por internet', 'tienda online', 'falabella.com', 'linio'
  ] },
  { categoryId: 'compras', keywords: [
    'compra', 'compras', 'falabella', 'almacen', 'miniso', 'flying tiger', 'variedades', 'cacharreria'
  ] },

  // ---------- Entretenimiento ----------
  { categoryId: 'suscripciones', keywords: [
    'suscripcion', 'suscripciones', 'netflix', 'spotify', 'youtube premium', 'youtube', 'hbo', 'max',
    'disney', 'disney+', 'star+', 'amazon prime', 'prime video', 'apple tv', 'apple music', 'paramount',
    'crunchyroll', 'deezer', 'tidal', 'mubi', 'vix', 'patreon', 'twitch', 'onlyfans', 'mensualidad'
  ] },
  { categoryId: 'cine', keywords: [
    'cine', 'pelicula', 'cinecolombia', 'cine colombia', 'cinemark', 'procinal', 'cinepolis', 'royal films', 'crispetas', 'palomitas'
  ] },
  { categoryId: 'eventos', keywords: [
    'evento', 'eventos', 'concierto', 'boleta', 'boletas', 'tuboleta', 'eticket', 'taquilla', 'festival',
    'teatro', 'show', 'museo', 'circo', 'partido', 'estadio', 'feria', 'exposicion'
  ] },
  { categoryId: 'salidas', keywords: [
    'salida', 'salidas', 'rumba', 'parche', 'discoteca', 'bolera', 'bolos', 'billar', 'parque de diversiones',
    'diversion', 'picnic', 'escape room', 'karaoke', 'tejo', 'cita', 'plan con amigos'
  ] },
  { categoryId: 'juegos', keywords: [
    'juego', 'juegos', 'videojuego', 'videojuegos', 'playstation', 'psn', 'ps plus', 'xbox', 'game pass',
    'nintendo', 'switch', 'steam', 'riot', 'epic games', 'free fire', 'roblox', 'fortnite'
  ] },
  { categoryId: 'hobbies', keywords: [
    'hobby', 'hobbies', 'pasatiempo', 'manualidades', 'pintura artistica', 'guitarra', 'instrumento',
    'fotografia', 'camara', 'lego', 'coleccion', 'jardineria', 'plantas', 'vivero', 'pesca', 'tienda de musica'
  ] },
  { categoryId: 'apuestas', keywords: [
    'apuesta', 'apuestas', 'apostar', 'casino', 'loteria', 'chance', 'baloto', 'betplay', 'wplay', 'rushbet',
    'rifa', 'tragamonedas', 'codere'
  ] },
  { categoryId: 'tabaco', keywords: [
    'cigarrillo', 'cigarrillos', 'cigarro', 'tabaco', 'vape', 'vapeador', 'vapeo', 'pod', 'esencias',
    'hookah', 'narguila', 'marlboro', 'encendedor'
  ] },

  // ---------- Viajes ----------
  { categoryId: 'tiquetes', keywords: [
    'tiquete', 'tiquetes', 'vuelo', 'vuelos', 'avion', 'avianca', 'latam', 'wingo', 'jetsmart', 'copa airlines',
    'clic air', 'satena', 'aeropuerto', 'pasaje aereo', 'terminal', 'boleto', 'viaje en bus', 'flota',
    'expreso', 'bolivariano', 'brasilia', 'equipaje'
  ] },
  { categoryId: 'hospedaje', keywords: [
    'hotel', 'hostal', 'hostel', 'airbnb', 'booking', 'hospedaje', 'alojamiento', 'motel', 'cabana',
    'glamping', 'finca', 'resort', 'decameron'
  ] },
  { categoryId: 'paseos', keywords: [
    'paseo', 'paseos', 'viaje', 'viajes', 'vacaciones', 'playa', 'camping', 'excursion', 'turismo', 'puente festivo'
  ] },
  { categoryId: 'tours', keywords: [
    'tour', 'tours', 'guia turistico', 'entrada parque', 'parque nacional', 'actividad', 'buceo',
    'parapente', 'rafting', 'snorkel', 'city tour', 'souvenir', 'recuerdos'
  ] },
  { categoryId: 'alquiler_vehiculo', keywords: [
    'alquiler de carro', 'alquiler de vehiculo', 'alquiler del carro', 'rent a car', 'renta de carro',
    'localiza', 'hertz', 'alquiler de moto', 'carro alquilado'
  ] },
  { categoryId: 'documentos_viaje', keywords: [
    'pasaporte', 'visa americana', 'visado', 'cita de la visa', 'tramite de visa', 'seguro de viaje',
    'asistencia de viaje', 'assist card', 'tasa aeroportuaria', 'apostilla'
  ] },

  // ---------- Educación ----------
  { categoryId: 'educacion', keywords: [
    'educacion', 'colegio', 'matricula', 'pension colegio', 'icfes'
  ] },
  { categoryId: 'universidad', keywords: [
    'universidad', 'semestre', 'matricula de la universidad', 'icetex', 'posgrado', 'maestria',
    'especializacion', 'diplomado', 'doctorado', 'credito educativo', 'pregrado'
  ] },
  { categoryId: 'cursos', keywords: [
    'curso', 'cursos', 'capacitacion', 'udemy', 'platzi', 'coursera', 'domestika', 'clase', 'clases',
    'taller', 'seminario', 'certificacion', 'libro', 'libros', 'kindle', 'profesor', 'tutor'
  ] },
  { categoryId: 'idiomas', keywords: [
    'ingles', 'idiomas', 'idioma', 'frances', 'aleman', 'portugues', 'italiano', 'duolingo', 'berlitz',
    'clases de ingles', 'open english', 'curso de ingles'
  ] },
  { categoryId: 'utiles', keywords: [
    'utiles', 'utiles escolares', 'papeleria', 'cuaderno', 'cuadernos', 'lapiz', 'lapices', 'esferos',
    'fotocopias', 'copias', 'impresiones', 'panamericana', 'colores', 'marcadores', 'agenda'
  ] },
  { categoryId: 'transporte_escolar', keywords: [
    'transporte escolar', 'ruta escolar', 'ruta del colegio', 'buseta del colegio', 'ruta de los ninos'
  ] },

  // ---------- Familia y mascotas ----------
  { categoryId: 'hijos', keywords: [
    'hijo', 'hija', 'hijos', 'bebe', 'panales', 'pañales', 'formula', 'tetero', 'juguete', 'juguetes',
    'coche bebe', 'ropa de bebe', 'onces del nino'
  ] },
  { categoryId: 'guarderia', keywords: [
    'guarderia', 'jardin infantil', 'jardin', 'ninera', 'cuidadora', 'babysitter', 'preescolar'
  ] },
  { categoryId: 'mesada_hijos', keywords: [
    'mesada', 'mesada hijo', 'mesada hija', 'mesada de los ninos', 'mesada del nino',
    'plata para el colegio', 'semanada'
  ] },
  { categoryId: 'apoyo_padres', keywords: [
    'ayuda a mama', 'ayuda a papa', 'plata para mama', 'plata para mi mama', 'plata para mi papa',
    'envio a mama', 'mercado mama', 'apoyo a mis padres', 'ayuda familiar', 'mesada a mama',
    'mesada de mama', 'mande a mi mama', 'mande a mama', 'envie a mi mama', 'mande a mi papa',
    'envie a mi papa', 'le di a mi mama', 'le di a mi papa', 'plata a mi mama', 'plata a mi papa'
  ] },
  { categoryId: 'familia', keywords: [
    'familia', 'mama', 'papa', 'mamá', 'papá', 'abuela', 'abuelo', 'hermano', 'hermana', 'cuota alimentaria',
    'tia', 'tio', 'suegra', 'pareja', 'novia', 'novio', 'esposa', 'esposo'
  ] },
  { categoryId: 'celebraciones', keywords: [
    'cumpleanos', 'cumple', 'fiesta', 'celebracion', 'aniversario', 'boda', 'matrimonio', 'bautizo',
    'primera comunion', 'grado', 'graduacion', 'navidad', 'novenas', 'halloween', 'baby shower', 'despedida', 'pastel'
  ] },
  { categoryId: 'donaciones', keywords: [
    'donacion', 'donaciones', 'diezmo', 'ofrenda', 'iglesia', 'caridad', 'fundacion', 'limosna', 'propina', 'vaca', 'colecta'
  ] },
  { categoryId: 'mascota', keywords: [
    'mascota', 'mascotas', 'perro', 'perra', 'gato', 'gata', 'purina', 'concentrado', 'whiskas', 'dog chow',
    'pedigree', 'chunky', 'pet shop', 'petshop', 'arena de gato', 'bano perro', 'peluqueria canina',
    'guarderia canina', 'laika'
  ] },
  { categoryId: 'veterinario', keywords: [
    'veterinario', 'veterinaria', 'vet', 'vacuna mascota', 'vacuna del perro', 'vacuna del gato',
    'consulta veterinaria', 'desparasitacion', 'esterilizacion'
  ] },

  // ---------- Trabajo y negocio ----------
  { categoryId: 'trabajo', keywords: [
    'trabajo', 'herramientas de trabajo', 'dotacion', 'viaticos', 'almuerzo de trabajo', 'reunion'
  ] },
  { categoryId: 'negocio', keywords: [
    'negocio', 'emprendimiento', 'local'
  ] },
  { categoryId: 'insumos', keywords: [
    'proveedor', 'proveedores', 'insumos', 'materia prima', 'mercancia', 'inventario', 'surtido',
    'materiales del negocio'
  ] },
  { categoryId: 'publicidad', keywords: [
    'publicidad', 'marketing', 'facebook ads', 'google ads', 'instagram ads', 'meta ads', 'tiktok ads',
    'pauta', 'volantes', 'tarjetas de presentacion', 'pendon'
  ] },
  { categoryId: 'pago_empleados', keywords: [
    'nomina empleados', 'pago empleado', 'pago a empleados', 'pago al empleado', 'sueldo empleado',
    'pago trabajador', 'jornal', 'jornalero', 'pago al ayudante', 'nomina del negocio', 'empleado'
  ] },
  { categoryId: 'oficina', keywords: [
    'oficina', 'coworking', 'arriendo oficina', 'arriendo de la oficina', 'wework', 'escritorio',
    'sala de juntas'
  ] },
  { categoryId: 'software', keywords: [
    'software', 'licencia', 'chatgpt', 'openai', 'claude', 'anthropic', 'github', 'copilot', 'icloud',
    'google one', 'google drive', 'dropbox', 'onedrive', 'microsoft 365', 'office 365', 'office', 'adobe',
    'canva', 'notion', 'figma', 'hosting', 'dominio', 'aws', 'vpn', 'antivirus', 'zoom'
  ] },
  { categoryId: 'envios', keywords: [
    'envio', 'envios', 'mensajeria', 'servientrega', 'interrapidisimo', 'coordinadora', 'envia', 'dhl',
    'fedex', 'deprisa', '4-72', 'paquete', 'encomienda', 'casillero'
  ] },

  // ---------- Ingresos ----------
  { categoryId: 'salario', keywords: [
    'nomina', 'sueldo', 'salario', 'quincena', 'pago de nomina', 'pago de la quincena', 'horas extra',
    'recargos', 'mi sueldo', 'pago del trabajo'
  ] },
  { categoryId: 'prima', keywords: [
    'prima', 'prima de servicios', 'prima de junio', 'prima de diciembre', 'prima navidena', 'cesantias',
    'intereses de cesantias', 'vacaciones', 'liquidacion', 'indemnizacion'
  ] },
  { categoryId: 'bonos', keywords: [
    'bono', 'bonificacion', 'comision', 'comisiones', 'comision de ventas', 'incentivo', 'propinas'
  ] },
  { categoryId: 'honorarios', keywords: [
    'honorarios', 'freelance', 'cuenta de cobro', 'cliente', 'factura cobrada', 'proyecto', 'consultoria',
    'asesoria', 'trabajo independiente', 'servicio prestado'
  ] },
  { categoryId: 'venta_bienes', keywords: [
    'venta del carro', 'venta de la moto', 'venta del celular', 'vendi el carro', 'vendi la moto',
    'vendi el celular', 'vendi mi', 'venta de usado', 'segunda mano', 'marketplace', 'carro', 'moto', 'bicicleta', 'celular', 'computador', 'televisor', 'nevera', 'muebles'
  ] },
  { categoryId: 'ventas', keywords: [
    'venta', 'ventas', 'ventas del negocio', 'vendi', 'vendimos', 'pedido de cliente', 'caja del dia',
    'ventas del dia'
  ] },
  { categoryId: 'arriendo_recibido', keywords: [
    'arriendo', 'alquiler', 'renta', 'arriendo recibido', 'canon', 'inquilino', 'pago del inquilino',
    'me pagaron el arriendo'
  ] },
  { categoryId: 'rendimientos', keywords: [
    'rendimiento', 'rendimientos', 'intereses', 'interes', 'intereses ganados', 'cdt', 'cajita', 'bolsillo',
    'rentabilidad', 'fiducia', 'fic'
  ] },
  { categoryId: 'dividendos', keywords: [
    'dividendo', 'dividendos', 'ganancia', 'ganancias', 'utilidades', 'venta de acciones', 'trading',
    'cripto', 'bitcoin', 'acciones'
  ] },
  { categoryId: 'pension', keywords: [
    'pension', 'mesada pensional', 'colpensiones', 'pensionado', 'pago de la pension'
  ] },
  { categoryId: 'subsidios', keywords: [
    'subsidio', 'subsidios', 'auxilio', 'auxilio de transporte', 'renta ciudadana', 'ingreso solidario',
    'familias en accion', 'caja de compensacion', 'subsidio familiar', 'devolucion del iva'
  ] },
  { categoryId: 'apoyo_familiar', keywords: [
    'mesada', 'apoyo familiar', 'me mandaron', 'me mando mi mama', 'me mando mi papa', 'me dio mi mama',
    'me dio mi papa', 'plata de mi mama', 'plata de mi papa', 'aporte de mi pareja', 'cuota alimentaria',
    'ayuda de'
  ] },
  { categoryId: 'regalo_recibido', keywords: [
    'regalo', 'regalos', 'me regalaron', 'aguinaldo', 'detalle', 'cumpleanos', 'navidad'
  ] },
  { categoryId: 'reembolsos', keywords: [
    'reembolso', 'reembolsos', 'devolucion', 'devoluciones', 'reintegro', 'me devolvieron',
    'devolucion de impuestos', 'legalizacion', 'viaticos'
  ] },
  { categoryId: 'cobro_prestamo', keywords: [
    'prestamo', 'deuda', 'me pago la deuda', 'me pagaron la deuda', 'me devolvio', 'cobro', 'cobre',
    'abono de la deuda', 'me abono'
  ] },
  { categoryId: 'premios', keywords: [
    'premio', 'premios', 'loteria', 'gane la loteria', 'rifa', 'chance', 'baloto', 'apuesta ganada', 'apuesta', 'apuestas',
    'concurso', 'sorteo'
  ] },
  { categoryId: 'herencias', keywords: [
    'herencia', 'herencias', 'sucesion', 'extraordinario'
  ] },

  // ---------- Otros gastos ----------
  { categoryId: 'imprevistos', keywords: [
    'imprevisto', 'imprevistos', 'emergencia', 'gasto inesperado'
  ] },

  // ---------- Finanzas y obligaciones ----------
  { categoryId: 'credito', keywords: [
    'credito', 'prestamo', 'cuota credito', 'cuota del credito', 'libranza', 'credito de libre inversion',
    'crediagil', 'addi', 'sistecredito', 'leasing', 'credito vehiculo', 'cuota carro', 'cuota moto', 'deuda', 'abono a deuda'
  ] },
  { categoryId: 'tarjeta', keywords: [
    'tarjeta', 'tarjeta de credito', 'tc', 'visa', 'mastercard', 'american express', 'amex', 'cuota tarjeta', 'pago tc', 'pago tarjeta'
  ] },
  { categoryId: 'intereses', keywords: [
    'intereses', 'interes', 'interes de mora', 'mora', 'intereses tarjeta', 'intereses del credito',
    'intereses de la tarjeta', 'intereses del credito', 'intereses de la deuda', 'intereses del prestamo'
  ] },
  { categoryId: 'impuestos', keywords: [
    'impuesto', 'impuestos', 'predial', 'dian', 'renta anual', 'declaracion de renta', 'retencion', 'iva',
    'ica', 'valorizacion'
  ] },
  { categoryId: 'tramites', keywords: [
    'notaria', 'tramite', 'tramites', 'cedula', 'certificado', 'registraduria', 'duplicado',
    'licencia de conduccion', 'pase', 'autenticacion', 'escrituras', 'camara de comercio', 'rut'
  ] },
  { categoryId: 'seguros', keywords: [
    'seguro', 'seguros', 'poliza', 'seguro de vida', 'seguro de salud', 'seguro hogar', 'exequial',
    'funeraria', 'los olivos'
  ] },
  { categoryId: 'seguridad_social', keywords: [
    'seguridad social', 'pila', 'planilla', 'aportes', 'arl', 'pension obligatoria', 'aporte a salud',
    'aportes a pension', 'mi planilla', 'aportes en linea', 'soi'
  ] },
  { categoryId: 'pension_voluntaria', keywords: [
    'pension voluntaria', 'fondo voluntario', 'afc', 'ahorro voluntario pension', 'skandia'
  ] },
  { categoryId: 'comisiones', keywords: [
    'comision bancaria', 'cuota de manejo', 'cuota manejo', '4x1000', '4 x 1000', 'gmf', 'retiro cajero',
    'costo transferencia', 'comision'
  ] },
  { categoryId: 'pago', keywords: [
    'ingreso', 'otros ingresos', 'pago recibido', 'me pagaron', 'me consignaron', 'me transfirieron',
    'me llego plata', 'abono', 'me entro plata'
  ] },
  { categoryId: 'inversion', keywords: [
    'inversion', 'acciones', 'etf', 'dividendo', 'dividendos', 'cdt', 'bolsa', 'trii', 'tyba', 'hapi',
    'binance', 'cripto', 'crypto', 'bitcoin', 'btc', 'usdt', 'rendimiento', 'rendimientos',
    'fondos de inversion', 'fiducia', 'fic', 'xtb', 'interactive brokers'
  ] },
  { categoryId: 'ahorro', keywords: [
    'ahorro', 'ahorros', 'alcancia', 'fondo de emergencia', 'bolsillo', 'bolsillos', 'reserva',
    'guardadito', 'cajita', 'meta de ahorro', 'nu cajita'
  ] },
  { categoryId: 'transferencia', keywords: [
    'transferencia', 'traspaso', 'transfiya', 'bre-b', 'consignacion', 'pse', 'giro', 'remesa',
    'nequi', 'daviplata', 'retiro', 'cajero', 'efectivo', 'movii', 'dale'
  ] }
];

// Categorías válidas para cada tipo de registro
const INCOME_CATEGORIES = new Set([
  'salario', 'prima', 'bonos', 'honorarios', 'ventas', 'venta_bienes', 'arriendo_recibido', 'rendimientos',
  'dividendos', 'pension', 'subsidios', 'apoyo_familiar', 'regalo_recibido', 'reembolsos', 'cobro_prestamo',
  'premios', 'herencias', 'pago'
]);
const TRANSFER_CATEGORIES = new Set(['transferencia', 'ahorro', 'inversion', 'tarjeta', 'credito', 'pago']);
// Categorías que no se sugieren para un gasto (son de ingreso)
const EXPENSE_EXCLUDED = INCOME_CATEGORIES;

/** Normaliza texto: minúsculas, sin tildes y con espacios simples. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9&+\-. ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Raíz simple de una palabra: quita plurales y diminutivos comunes. */
function stem(word: string): string {
  let w = word;
  if (w.length > 5) w = w.replace(/(it[oa]s?|ic[oa]s?|cit[oa]s?)$/, ''); // mercadito → mercad
  if (w.length > 4) w = w.replace(/(es|s)$/, '');                      // llantas → llanta
  if (w.length > 4) w = w.replace(/[aeo]$/, '');                       // llanta → llant
  return w;
}

// Reglas precompiladas para no normalizar en cada pulsación
interface CompiledKeyword { text: string; isPhrase: boolean; stem: string; weight: number }
const COMPILED = CATEGORY_RULES.map(rule => ({
  categoryId: rule.categoryId,
  keywords: rule.keywords.map<CompiledKeyword>(kw => {
    const text = normalizeText(kw);
    const isPhrase = text.includes(' ');
    return { text, isPhrase, stem: isPhrase ? '' : stem(text), weight: GENERIC_WORDS.has(text) ? 0.5 : 1 };
  })
}));

/** Palabras clave normalizadas por categoría (para el buscador del selector). */
export const CATEGORY_KEYWORDS: Record<string, string[]> = Object.fromEntries(
  COMPILED.map(r => [r.categoryId, r.keywords.map(k => k.text)])
);

/** Puntúa todas las categorías para un texto ya normalizado. */
function scoreCategories(normalized: string): Map<string, number> {
  const tokens = normalized.split(' ').filter(Boolean);
  const tokenStems = tokens.map(stem);
  const padded = ` ${normalized} `;
  const scores = new Map<string, number>();

  for (const rule of COMPILED) {
    let score = 0;
    // Mejor puntaje por palabra del concepto: una palabra cuenta una sola vez por categoría
    const perToken = new Array<number>(tokens.length).fill(0);
    for (const kw of rule.keywords) {
      if (kw.isPhrase) {
        // Frase completa: la coincidencia más fuerte
        if (padded.includes(` ${kw.text} `)) score += 3 * kw.weight + kw.text.split(' ').length;
        continue;
      }
      tokens.forEach((t, i) => {
        let v = 0;
        if (t === kw.text) v = 2 * kw.weight;                                         // palabra exacta
        else if (kw.stem.length >= 4 && tokenStems[i] === kw.stem) v = 1.5 * kw.weight; // plural/diminutivo
        else if (kw.text.length >= 5 && t.length >= 4 && kw.text.startsWith(t)) v = 0.6 * kw.weight; // a medio escribir
        else if (kw.text.length >= 5 && t.length >= 5) v = 1.4 * parecido(t, kw.text) * kw.weight;   // mal escrito o dictado parecido
        if (v > perToken[i]) perToken[i] = v;
      });
    }
    score += perToken.reduce((a, b) => a + b, 0);
    if (score > 0) scores.set(rule.categoryId, score);
  }
  return scores;
}

/**
 * Palabra del texto que identifica la categoría ("zapatos para mi hijo" → "zapatos").
 * Gana la palabra con más puntaje para esa categoría; en empate, la más específica
 * (la que aparece más adelante en la lista de la categoría: "Netflix" antes que "suscripción").
 */
export function palabraClave(texto: string, categoryId: string): string | null {
  const reglas = COMPILED.filter(r => r.categoryId === categoryId);
  if (!reglas.length) return null;
  let mejor: { palabra: string; v: number; k: number } | null = null;
  for (const palabra of texto.split(/\s+/)) {
    const t = normalizeText(palabra);
    if (t.length < 2) continue;
    const st = stem(t);
    for (const regla of reglas) {
      regla.keywords.forEach((kw, k) => {
        if (kw.isPhrase) return;
        let v = 0;
        if (t === kw.text) v = 2 * kw.weight;
        else if (kw.stem.length >= 4 && st === kw.stem) v = 1.5 * kw.weight;
        else if (kw.text.length >= 5 && t.length >= 5) {
          const p = parecido(t, kw.text);
          if (p >= 0.8) v = 1.4 * p * kw.weight;
        }
        if (v > 0 && (!mejor || v > mejor.v || (v === mejor.v && k > mejor.k))) mejor = { palabra, v, k };
      });
    }
  }
  return mejor ? (mejor as { palabra: string }).palabra : null;
}

/** Registro previo usado para aprender del historial. */
export interface CategoryHistoryItem { name?: string; icon?: string }

/** Busca en el historial la categoría más usada para un concepto igual o que empiece igual. */
function predictFromHistory(normalized: string, history: CategoryHistoryItem[]): string | null {
  const exact = new Map<string, number>();
  const prefix = new Map<string, number>();
  for (const h of history) {
    if (!h.name || !h.icon) continue;
    const n = normalizeText(h.name);
    if (!n) continue;
    if (n === normalized) exact.set(h.icon, (exact.get(h.icon) || 0) + 1);
    else if (normalized.length >= 4 && n.startsWith(normalized)) prefix.set(h.icon, (prefix.get(h.icon) || 0) + 1);
  }
  const best = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  return best(exact) || best(prefix);
}

/**
 * Predice la categoría a partir del concepto ingresado.
 * @param title   Concepto escrito por el usuario.
 * @param options kind: tipo de registro; history: registros previos para aprender.
 * @returns id de categoría o null si no hay coincidencia.
 */
export function predictCategory(
  title: string,
  options: { kind?: MovementKind; history?: CategoryHistoryItem[] } = {}
): string | null {
  if (!title || typeof title !== 'string') return null;
  // "unas" (artículo) no es "uñas": sin la ñ escrita no cuenta para belleza
  const normalized = normalizeText(/uñas/i.test(title) ? title : title.replace(/(^|\s)unas(?=\s|$)/gi, ' '));
  if (normalized.length < 2) return null;

  const { kind, history } = options;
  const allowed = (id: string) =>
    kind === 'income' ? INCOME_CATEGORIES.has(id)
      : kind === 'transfer' ? TRANSFER_CATEGORIES.has(id)
      : kind === 'expense' ? !EXPENSE_EXCLUDED.has(id)
      : true;

  // 1. Historial del usuario (lo que ya eligió antes para ese concepto)
  if (history && history.length) {
    const learned = predictFromHistory(normalized, history);
    if (learned && allowed(learned)) return learned;
  }

  // 2. Puntaje por palabras clave; empate → la regla que aparece primero
  const scores = scoreCategories(normalized);
  let bestId: string | null = null;
  let bestScore = 0;
  for (const rule of COMPILED) {
    const s = scores.get(rule.categoryId) || 0;
    if (s > bestScore && allowed(rule.categoryId)) {
      bestScore = s;
      bestId = rule.categoryId;
    }
  }
  return bestId;
}
