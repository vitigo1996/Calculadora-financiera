# Mis Finanzas — Funcionamiento de la aplicación

Auditoría funcional y técnica de la versión 1.22.0. Sirve como base para escribir los tutoriales y las ventanas de ayuda.

> Estado de la ayuda: el **Tutorial** (Ajustes → Tutorial) y las **ventanas de ayuda** (botón `?` de cada sección) aún no se han actualizado. Todavía dicen "Yo" en lugar de "Principal" y sus capturas son de versiones anteriores. Se actualizarán cuando se indique.

---

## 1. Visión general

- **Plataforma:** aplicación Android (Capacitor 6). También funciona en el navegador para pruebas.
- **Interfaz:** React 18 + TypeScript + Tailwind CSS. Los íconos son de `lucide-react`.
- **Datos:** todo se guarda en el dispositivo (`localStorage`). No hay cuentas de usuario ni servidor.
  - La única consulta a internet es la tasa del dólar (open.er-api.com).
- **Moneda:** COP o USD por registro. Todo se convierte a la **moneda base** con la tasa vigente.
- **Navegación inferior** (4 pestañas, con animación de deslizamiento al cambiar):

| Pestaña | Contenido |
|---|---|
| Movimientos | Submenú **Billetera \| Deudas**; Registro de movimientos |
| Presupuesto | Submenú **Presupuesto \| Portafolio**; detalle de Vivienda, Obligaciones, Tarjetas y Suscripciones |
| Análisis | Carrusel con Análisis de finanzas, Gastos del mes y Proporción del portafolio |
| Ajustes | Perfil, Modo visual, Tema de colores, Moneda base, Tutorial, Respaldo, Restablecer, Acerca de |

Hay dos comportamientos comunes a las secciones:
- **Modo edición:** el botón lápiz de cada sección activa el modo edición. Solo en ese modo aparecen, en cada ítem, los botones **editar** y **eliminar** y el arrastre para reordenar. El botón cambia a ✓ para salir.
- **Ocultar saldos:** cuando está activo, los montos se muestran como `••••••`.

---

## 2. Movimientos

### 2.1 Billetera
Cuentas de dinero disponible (efectivo, bancos, etc.). Cada cuenta tiene **nombre**, **moneda** y **saldo**.
- **+** crea una cuenta.
- En modo edición, cada cuenta se puede editar (nombre, moneda, saldo con calculadora), eliminar o reordenar.

### 2.2 Deudas
Dos listas:
- **Debo** (por pagar).
- **Me deben** (por cobrar).

Cada deuda tiene nombre, monto, moneda y tipo. Se crea, edita, elimina y reordena igual que la Billetera.

### 2.3 Registrar un movimiento (botón **+** de Registro)
La ventana tiene tres tipos: **Gasto**, **Ingreso** y **Transferencia**.

| Tipo | Origen | Destino | Efecto |
|---|---|---|---|
| Gasto | Cuenta de Billetera | Gasto general, Tarjeta de crédito (pago) o Deuda por pagar (abono) | Resta del origen. Un pago a tarjeta crea un abono en la tarjeta. Un abono a deuda baja su monto. |
| Gasto con tarjeta | Tarjeta de crédito | — (se eligen las **cuotas**: 1 = contado) | Crea una **compra** en la tarjeta. No mueve dinero de la Billetera. |
| Ingreso | Ingreso general o Deuda a favor (cobro) | Cuenta de Billetera | Suma al destino. Un cobro baja el monto de la deuda a favor. |
| Transferencia | Billetera o Portafolio | Billetera o Portafolio | Resta del origen y suma al destino. Si las monedas difieren, se convierte con la tasa vigente y se muestra la conversión. |

- **Categoría automática:** el ícono se detecta del concepto escrito (`categoryPredictor`).
  - Aprende de conceptos ya registrados.
  - Puntúa por palabras clave.
  - Un ingreso solo recibe categorías de ingreso.
  - Tocar el ícono permite elegir la categoría a mano.
- **Saldo insuficiente:** si un gasto o una transferencia deja el origen en negativo, no se registra y aparece un aviso.
- **Monto:** todos los campos de monto tienen una calculadora (+ / −).

### 2.4 Registro (lista)
Lista unificada de movimientos de Billetera y compras con tarjeta, del más reciente al más antiguo.
- Se cargan 10 a la vez.
- **Filtros:**
  - Categoría: las presentes en el período, cada tarjeta por separado e ingresos.
  - Tiempo: 1, 2 o 3 meses, o todo.
- Cada registro muestra el concepto, la fecha, el origen ("De:") y el destino ("Hacia:").
  - Las compras en cuotas muestran el avance de cuotas.
- **En modo edición:**
  - **Editar registro:** solo cambia **Concepto**, **Categoría** y **Monto**.
    - En un movimiento de Billetera, se revierte el registro original y se vuelve a aplicar con el monto nuevo. Así, si el monto sube se toma la diferencia del origen; si baja, se le devuelve. El destino (tarjeta, deuda o cuenta) se ajusta igual.
    - Se conservan la fecha y la posición del registro.
    - Si al subir el monto el origen quedaría negativo, aparece el aviso de **saldo disponible** y no se cambia nada.
    - En una compra con tarjeta, se actualiza la compra. Si estaba antes de un corte, se recalcula el corte.
  - **Eliminar:** revierte exactamente el efecto del registro sobre saldos, tarjetas, cuotas, cortes y deudas.

---

## 3. Presupuesto

### 3.1 Resumen
Filas que se pueden tocar para abrir su detalle:
- **Vivienda**
- **Obligaciones**
- **Tarjetas**
- **Total** (suma de las tres)

Debajo hay dos bloques, cada uno con su detalle en solo lectura:
- **Mitad de Mes:** pagos con fecha límite del 16 al último día del mes. Se pagan con la quincena del 15.
- **Fin de Mes:** pagos con fecha límite del 1 al 15. Se pagan con la quincena de fin de mes.

Otros elementos:
- **Suscripciones** se abre con el botón flotante de abajo a la derecha. **No suman** al total del presupuesto.
- Al entrar a un detalle se oculta el menú Presupuesto | Portafolio. Se vuelve con "‹ Presupuesto".

### 3.2 Vivienda
Gastos del hogar: nombre, valor mensual, moneda y fecha límite de pago.
- Con más de un aportante, cada gasto muestra cuánto le toca a cada persona.
- Fuera del modo edición, un botón alterna el gasto entre **compartido** e **individual**.
- En modo edición: editar, eliminar y reordenar.

### 3.3 Obligaciones
Créditos y préstamos: cuota mensual, moneda y día límite de pago. El total de la deuda ya no se pide en la ventana; si una obligación lo tenía, se conserva.
- El reparto y el botón compartido/individual funcionan igual que en Vivienda.
- Un abono a una obligación baja su total de deuda (solo en registros antiguos; ver §8).

### 3.4 Tarjetas
Cada tarjeta muestra:
- **Pago del Mes** y **Deuda Total**.
- **Cupo** y **Cupo disponible**.
- Próximas fechas de **corte** y de **pago**.

Cómo se calcula:
- **Pago del Mes:**
  - Compras en cuotas: la cuota fija de cada compra pendiente.
  - Compras de contado: el saldo facturado en el corte, o el saldo pendiente si no hay corte.
- **Corte de facturación** (tijera): congela el saldo actual como "facturado". Las compras posteriores quedan para el siguiente corte. El corte se puede deshacer.
  - Un pago que cubre el corte lo cierra. Si ese pago se elimina, el corte se restaura.
- **Pago a tarjeta:** se registra desde Registro (Gasto → destino Tarjeta). El pago se reparte así:
  1. Una cuota a cada compra en cuotas, de la más antigua a la más reciente.
  2. La deuda de contado.
  3. Si sobra, se abona al saldo de las compras en cuotas.
- Las compras se registran y editan desde **Registro**, no desde esta pantalla.

### 3.5 Suscripciones
Campos: nombre, precio, número de miembros (el precio se divide entre ellos), frecuencia **mensual/anual** y moneda.
- En modo edición: editar, eliminar y reordenar.

### 3.6 Portafolio
Activos de ahorro e inversión: nombre, moneda y saldo.
- Si la moneda del activo difiere de la moneda base, se muestra la tasa (TRM) y se puede actualizar en vivo.
- En modo edición: editar, eliminar y reordenar.
- El Portafolio puede ser origen o destino de transferencias.

---

## 4. Análisis

Carrusel infinito de tres tarjetas, con puntos abajo para saltar entre ellas.

### 4.1 Análisis de finanzas
- Selector **mes anterior / mes actual**. El mes actual cuenta del día 1 a hoy.
- Fila deslizable de 5 cuadros: Presupuesto, Ritmo, Ahorro, Deudas y Suscripciones.
  - Siempre hay uno seleccionado.
  - Debajo de la fila hay un **indicador de puntos** (uno por cuadro). El punto alargado marca el cuadro abierto; tocar un punto lo abre.
- El cuadro abierto muestra su detalle:

| Cuadro | Qué muestra | Regla |
|---|---|---|
| Presupuesto | Anillo con lo gastado en el mes en 3 grupos: Necesidades, Gastos fijos y Gastos variables | **Necesidades:** lo que coincide por nombre con un gasto de Vivienda.<br>**Gastos fijos:** abonos a deudas y obligaciones.<br>**Variables:** el resto, incluidas las compras con tarjeta por su valor total.<br>No cuentan los pagos a tarjetas ni las transferencias. |
| Ritmo | Ingresos y gastos acumulados día a día | Bien hasta 80% del ingreso registrado; atención hasta 100%; alto por encima. En el mes actual muestra la proyección al cierre. |
| Ahorro | Batería con lo neto que entró al Portafolio | Meta fija: **20%** del ingreso del Principal. |
| Deudas | Cada deuda por pagar con **Deuda**, **Abono** del mes y **Terminarías** | La proyección es al ritmo del abono del mes. Sin abono se muestra "Sin abono". |
| Suscripciones | Velocímetro y lista con el valor mensual de cada suscripción | Las anuales se dividen en 12. Sano ≤ **5%**, moderado ≤ **10%**, alto por encima. La escala llega a 15%. |

Base de los porcentajes: el ingreso mensual del **Principal** (Ajustes → Perfil → Ingresos).

### 4.2 Gastos del mes
Las 5 categorías con más gasto del mes elegido, como barras horizontales. Las compras con tarjeta cuentan por su valor total; los pagos a tarjeta no cuentan.

### 4.3 Proporción del portafolio
Torta isométrica con la parte de cada activo en el total, en moneda base.

---

## 5. Ajustes

| Opción | Detalle |
|---|---|
| **Perfil → Ingresos** | Hasta 4 aportantes: Principal y Persona 2 a 4. Un aportante cuenta si tiene ingreso. Con más de uno, la app pasa a modo compartido. |
| **Perfil → Método de reparto** | **Proporcional (%)** (según ingresos) o **Partes iguales**. Define cuánto le toca al Principal de cada gasto compartido. |
| **Perfil → Método de análisis** | Solo existe **Análisis básico** (siempre seleccionado). Son las reglas fijas de §4. |
| **Perfil → Recordatorio** | Notificación diaria "Recuerda registrar tus gastos" a la hora elegida (por defecto 21:00). Solo llega si ese día no hubo cambios. Se programan 14 días por adelantado. |
| **Perfil → Ocultar saldos** | Visible / Oculto. |
| **Modo visual** | Claro / Oscuro. |
| **Tema de colores** | Azul, Verde, Amarillo o Rosado. Funciona en claro y oscuro. |
| **Moneda base** | COP o USD. Todos los totales se convierten a esta moneda. |
| **Tutorial** | Guía paso a paso (pendiente de actualizar). |
| **Respaldo de datos** | Exportar respaldo **JSON** (se puede restaurar), exportar resumen **Excel**, o **Importar** un respaldo (se valida y se pide confirmación antes de reemplazar). En Android abre el menú Compartir. |
| **Restablecer** | Borra todos los datos, con confirmación. |
| **Acerca de** | Menú con el nombre, la versión, el desarrollador y la nota de privacidad. |

---

## 6. Cálculos principales (`services/financeCalculations.ts`)

- **Proporción del Principal** en gastos compartidos (`ratioPrincipal`):
  - Proporcional: ingreso del Principal ÷ ingreso total.
  - Partes iguales: 1 ÷ número de aportantes.
  - Un gasto marcado como individual cuenta al 100%.
- **Presupuesto:**
  - Vivienda: parte del Principal de cada gasto.
  - Obligaciones: parte del Principal de cada cuota (`obligationMonthlyAmount`).
  - Tarjetas: pago del mes de cada una.
  - El total es la suma de los tres.
- **Suscripción mensual:** precio ÷ miembros. Las anuales se dividen en 12.
- **Conversión:** `convertToBase` usa la tasa USD/COP vigente (3.600 por defecto).
- **Fechas de compras:** `parsePurchaseDate` acepta ISO, dd/mm/aaaa, aaaa-mm-dd, fechas en español y marcas de tiempo del id.

---

## 7. Arquitectura y datos

### 7.1 Estructura
```
src/
  App.tsx                     Pestañas, animación, teclado y bloqueo de scroll en ventanas
  context/
    FinanceContext.tsx        Estado global, operaciones y guardado automático
    ThemeContext.tsx          Modo claro/oscuro y tema de colores
  models/finance.ts           Tipos de datos
  services/
    movementService.ts        Registrar, revertir y editar movimientos (funciones puras, con pruebas)
    financeCalculations.ts    Presupuesto, tarjetas, cuotas, conversión y fechas
    financialAdvisorService.ts Reglas del Análisis de finanzas
    analyticsService.ts       Gasto por categoría
    categoryPredictor.ts      Detector de categorías
    storageService.ts         Guardar/cargar, respaldo JSON y Excel
    dataValidation.ts         Validación y migración de datos guardados o importados
    reminderService.ts        Recordatorio diario (notificaciones locales)
    currencyService.ts        Tasa del dólar en vivo
    fileExportService.ts      Entrega de archivos (Compartir en Android / descarga en navegador)
    defaultData.ts            Datos iniciales
    idService.ts              Generador de ids
  components/ui/              Componentes reutilizables (calculadora de monto, selector, íconos, ventanas)
  features/
    billetera/                Movimientos: Billetera, Registro y ventana de registro
    deudas/                   Deudas (dentro de Movimientos)
    presupuesto/              Resumen y navegación al detalle
    gastos_fijos/             Vivienda y Obligaciones
    tarjetas/                 Tarjetas de crédito
    suscripciones/            Suscripciones
    portafolio/               Portafolio
    analisis/                 Pestaña Análisis y su carrusel
    ajustes/                  Ajustes, Acerca de y Tutorial
```

### 7.2 Almacenamiento local

| Clave | Contenido |
|---|---|
| `app_finanzas_data_v7` | Todos los datos financieros (`AppFinanceData`) |
| `app_theme` | `light` / `dark` |
| `app_accent` | `azul` / `verde` / `amarillo` / `rosado` |
| `app_hide_balances` | `true` / `false` |
| `app_reminder` | `{ enabled, time }` |
| `app_last_activity` | Último día con cambios (para el recordatorio) |

Cómo se manejan los datos:
- Los datos se guardan en cada cambio. Si el guardado falla, aparece un aviso rojo que invita a exportar un respaldo.
- Al cargar o importar, `validateFinanceData`:
  - Comprueba la estructura y normaliza los números.
  - Elimina campos retirados (`analysisMethod`, `customBudgetSplit`).
  - Renombra al aportante "Yo" como "Principal".

### 7.3 Trazabilidad de movimientos
Cada movimiento guarda lo que realmente aplicó, para poder revertirlo con exactitud al eliminarlo o editarlo:
- `sourceApplied` y `destApplied`.
- `cardPaymentId`.
- `installmentAllocations`.
- `clearedCutoff`.

Los registros antiguos sin estos campos se revierten con la lógica heredada.

---

## 8. Limpieza realizada en esta revisión

- **Nombres y ubicación:**
  - `CreditosSuscripcionesView` → `features/tarjetas/TarjetasView`.
  - El carrusel de análisis y la torta se movieron a `features/analisis/components/`.
  - `AcercaDeModal` → `AcercaDe` (ahora es un menú).
  - Pestaña `portafolio` → `analisis`.
  - `ratioYo` → `ratioPrincipal`.
- **Lógica duplicada:** la cuota de obligación se calculaba en tres lugares. Ahora usa una sola función (`obligationMonthlyAmount`).
- **Código muerto eliminado:**
  - Estado e ícono sin uso en Billetera.
  - Ramas del selector de íconos que nunca se activaban.
  - Encabezado "Gastos Fijos" y sección de suscripciones dentro de Gastos Fijos, que nunca se mostraban.
  - Props sin uso de `CustomSelect`.
  - `setTheme` del tema.
  - Variable CSS `--keyboard-inset`, que se calculaba sin usarse.
  - Caché de la tasa del dólar, que se escribía y nunca se leía.
- **Corrección:** en Registro, un pago a una tarjeta cuyo nombre empieza por "Tarjeta" mostraba "Tarjeta Tarjeta …".
- **Comentarios:** se tradujeron al español los que estaban en inglés.
- **Verificación:**
  - TypeScript sin errores, también con `noUnusedLocals`/`noUnusedParameters`.
  - ESLint sin avisos.
  - 76 pruebas pasando (5 nuevas para editar registros). Tras la segunda revisión: 78.
  - Knip sin archivos, dependencias ni exportaciones sin uso.

---

## 9. Segunda revisión (propuestas aprobadas)

1. **Campos retirados del modelo** (nunca los llenaba ni los mostraba la interfaz). Al cargar o importar datos se quitan automáticamente:
   - `davidAmount` y `danielaAmount` en obligaciones. Si una obligación antigua tenía la cuota en `davidAmount`, se pasa a `totalAmount` antes de quitarlo, para que el presupuesto no cambie.
   - `minPaymentOverride` y `lastCutoffDate` en tarjetas.
   - `billingMonth` en suscripciones.
   - `referenceCode` en vivienda.
   - `healthPensionRate` en aportantes.
   - `portfolioExtras` en los datos generales.
   - `icon` en cuentas, deudas, activos, vivienda, obligaciones y suscripciones, y `color` en activos.
   - Por eso "Necesidades" en el Análisis ahora coincide solo por nombre con Vivienda.
2. **Método de reparto `equal_remaining` retirado.** Si estaba guardado, pasa a Proporcional.
3. **Destino `obligation`:** se quitó de la ventana de registro. El servicio lo conserva solo para editar o eliminar registros antiguos con ese destino.
4. **Excel:**
   - Registro: Tipo distingue Gasto, Ingreso y Transferencia. Las columnas Origen y Destino quedan como en la app (en un ingreso, la cuenta es el destino). La tarjeta aparece una sola vez como "Tarjeta …".
   - Vivienda, Obligaciones y Tarjetas muestran el día de pago (y el de corte en tarjetas) en lugar de la quincena, que ya no se elige en la app.
   - Suscripciones ya no tiene la columna Periodo.
5. **`addSubscription`** ya no declara `paymentDay`.
6. **`noUnusedLocals` y `noUnusedParameters`** activados en `tsconfig.json`.
7. **Nombre de tarjeta:** una sola función (`cardLabel`) antepone "Tarjeta" una vez en Registro, en el filtro de categorías y en el Excel.
8. **Textos ajustados a su función:**
   - Estados vacíos: "Toca +" en lugar de "Haz clic en +".
   - Ventana de registro: título "Registrar Movimiento" y pestaña "Transferencia".
   - Método de reparto: "Partes iguales" en lugar de "50 / 50 Equitativo", porque reparte entre todos los aportantes.
   - Deudas: el selector Me deben / Debo se llama "Tipo".
   - Tarjetas: "Día de Corte" y un mensaje de corte que explica qué hace.
   - Vivienda y Obligaciones: "Día Límite de Pago".
   - Restablecer: dice qué datos se borran.
   - Títulos emergentes: "Editar cuenta", "Editar deuda", "Editar tarjeta", "Eliminar Deuda" y "Toca para cambiar la categoría".
9. **Pendiente:** el tutorial y las ventanas de ayuda (`?`) siguen sin actualizarse hasta que se indique. La ayuda del Análisis aún dice "por nombre o categoría".
