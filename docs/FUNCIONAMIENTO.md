# Mis Finanzas — Funcionamiento de la aplicación

Descripción funcional y técnica de la versión 2.2.0.

---

## 1. Visión general

- **Plataforma:** aplicación Android (Capacitor 6). También funciona en el navegador para pruebas.
- **Interfaz:** React 18 + TypeScript + Tailwind CSS. Los íconos son de `lucide-react`.
- **Datos:** todo se guarda en el teléfono (`localStorage`). No hay cuentas de usuario ni servidor.
  - Consultas a internet: la tasa del dólar (open.er-api.com) y, una sola vez, la descarga del modelo de voz para el dictado.
- **Moneda:** COP o USD por registro. Todo se convierte a la **moneda base** con la tasa vigente.

### 1.1 Pantalla de inicio
De arriba hacia abajo:
- **Barra de saldos** (fija arriba): botón ☰ del menú y el saldo de cada cuenta. Tocarla abre **Cuentas**.
- **Gráfica del saldo total** de las cuentas, con rango de 1 semana, 2 semanas o 1 mes.
- **Movimientos:** los 3 más recientes. Tocar la tarjeta abre la lista completa.
- **Accesos:** Cuentas, Deudas, Presupuesto y Portafolio.
- **Análisis:** carrusel con el análisis del mes (§5).
- **Botón +** (flotante): registrar un movimiento.

Cada sección se abre como una ventana desde abajo (Cuentas, desde arriba) y se cierra deslizándola o con el botón Atrás.

### 1.2 Comportamientos comunes
- **Modo edición:** el lápiz de cada sección muestra, en cada ítem, los botones **editar** y **eliminar** y el arrastre para reordenar. El botón cambia a ✓ para salir.
- **Ocultar saldos:** los montos se muestran como `••••••`.
- **Ayuda:** el botón `?` de cada sección abre una ventana con su explicación.

---

## 2. Cuentas, movimientos y deudas

### 2.1 Cuentas
Los lugares donde tienes dinero disponible (efectivo, bancos, apps). Cada cuenta tiene **nombre**, **moneda** y **saldo**.
- **+** crea una cuenta.
- Con el lápiz se edita el nombre, se corrige el saldo (con calculadora), se elimina o se reordena. Corregir el saldo así no crea un movimiento.

### 2.2 Registrar un movimiento (botón **+**)
Tres tipos: **Gasto**, **Ingreso** y **Transferencia**.

| Tipo | Origen | Destino | Efecto |
|---|---|---|---|
| Gasto | Cuenta | Gasto general, tarjeta de crédito (pago) o deuda por pagar (abono) | Resta del origen. Un pago a tarjeta crea un abono en la tarjeta. Un abono a deuda baja su monto. |
| Gasto con tarjeta | Tarjeta de crédito | — (se eligen las **cuotas**: 1 = contado) | Crea una **compra** en la tarjeta. No mueve dinero de las cuentas. |
| Ingreso | Ingreso general o deuda a favor (cobro) | Cuenta o activo del portafolio | Suma al destino. Un cobro baja el monto de la deuda a favor. |
| Transferencia | Cuenta o activo | Cuenta o activo | Resta del origen y suma al destino. Si las monedas difieren, se convierte con la tasa vigente. |

- **Categoría automática:** se detecta del concepto (`categoryPredictor`): aprende de los conceptos ya registrados y puntúa por palabras clave. Un ingreso solo recibe categorías de ingreso. Tocar el ícono permite elegirla a mano.
- **Dictar movimiento:** se dice el movimiento en voz alta y se llenan tipo, concepto, monto, cuenta y destino (`registroVoz`).
  - En el teléfono transcribe dentro del dispositivo con Whisper (plugin nativo `Dictado`), sin internet. El modelo se descarga una vez.
  - Si corriges un dictado antes de guardarlo, la app aprende cómo se transcriben tus cuentas (`aprendizajeDictado`).
- **Saldo insuficiente:** si un gasto o una transferencia deja el origen en negativo, no se registra y aparece un aviso.
- **Monto:** todos los campos de monto tienen calculadora (+ / −).

### 2.3 Movimientos (lista)
Lista unificada de movimientos de las cuentas y compras con tarjeta, del más reciente al más antiguo. Se cargan 10 a la vez.
- **Filtros:** tiempo (1, 2 o 3 meses, o todo) y categoría (las presentes en el período, cada tarjeta por separado e ingresos).
- Cada registro muestra concepto, fecha, origen ("De:") y destino ("Hacia:"). Las compras en cuotas muestran su avance.
- **En modo edición:**
  - **Editar:** cambia concepto, categoría y monto. Se revierte el registro original y se aplica de nuevo con el monto nuevo; origen y destino se ajustan. Se conservan fecha y posición.
  - **Eliminar:** revierte exactamente el efecto del registro sobre saldos, tarjetas, cuotas, cortes y deudas.

### 2.4 Deudas
- **Debo** (por pagar) y **Me deben** (por cobrar), con nombre, monto y moneda.
- Se abona con un gasto que tenga la deuda como destino y se cobra con un ingreso que la tenga como origen. El monto baja solo.

---

## 3. Presupuesto

Lo que hay que pagar cada mes, para conocerlo y controlarlo. Aquí no se registran movimientos.

### 3.1 Resumen
- Filas **Vivienda**, **Obligaciones** y **Tarjetas** (se tocan para abrir su detalle) y el **Total gastos**.
- **Mitad de Mes:** pagos con día límite del 16 al último día del mes (se pagan con la quincena del 15).
- **Fin de Mes:** pagos con día límite del 1 al 15 (se pagan con la quincena de fin de mes).

### 3.2 Vivienda
Gastos del hogar (arriendo, administración, servicios): nombre, valor mensual, moneda y día de pago.
- Con más de un aportante, cada gasto muestra cuánto le toca a cada persona y se puede marcar como **compartido** o **individual**.

### 3.3 Obligaciones
Cuotas fijas (créditos, préstamos, seguros, colegio): nombre, cuota mensual y día de pago. El saldo total de un crédito se lleva en Deudas.
- El reparto compartido/individual funciona igual que en Vivienda.

### 3.4 Asociación con los movimientos
El análisis da por pagado un gasto de Vivienda u Obligaciones si en el mes hay un movimiento o compra con tarjeta con su **mismo nombre**:
- No cuentan mayúsculas, tildes ni las palabras "pago", "cuota", "abono", "de", "del", "la", "el", "al", "mes" y "mensual".
- Basta con que las palabras importantes de uno estén todas en el otro: "Internet" ↔ "Pago de internet".
- Una obligación también se asocia con el abono a una deuda del mismo nombre: "Cuota carro" ↔ deuda "Carro". Vivienda no se asocia con deudas.

### 3.5 Tarjetas
Cada tarjeta muestra **Pago del Mes**, **Deuda Total**, **Cupo**, **Cupo disponible** y las próximas fechas de **corte** y **pago**.
- **Pago del Mes:** la cuota fija de cada compra en cuotas pendiente, más el saldo de contado (el facturado en el corte o, si no hay corte, el pendiente).
- **Corte** (tijera): congela el saldo actual como facturado; las compras siguientes pasan al próximo pago. Se puede deshacer. Un pago que lo cubre lo cierra; si ese pago se elimina, el corte se restaura.
- **Pago a tarjeta** (gasto con la tarjeta como destino), repartido así: una cuota a cada compra en cuotas (de la más antigua a la más reciente), luego la deuda de contado y, si sobra, el saldo de las compras en cuotas.

---

## 4. Portafolio

Activos de ahorro e inversión: nombre, moneda, saldo y **tipo**:
- **Ahorro** (por defecto), **Inversión** o **Fondo de emergencia**. El tipo se muestra como etiqueta y lo usa el análisis.
- En un activo en otra moneda se muestra la tasa (TRM) y se puede actualizar en vivo.
- Se lleva dinero con una transferencia desde una cuenta y se saca con una transferencia hacia una cuenta. Los rendimientos son ingresos con el activo como destino.

---

## 5. Análisis

Carrusel infinito de tres tarjetas, con puntos abajo para saltar entre ellas. Cada tarjeta crece con su contenido y como mínimo llena la pantalla; todo se desplaza con la pantalla principal.

Debajo de cada gráfico hay un texto de análisis generado con reglas que cruzan varios datos del mes (`textosAnalisis`). Cada frase lleva un emoji según su tono (✅ bien, ⚠️ cuidado, 🔴 mal, 📊 dato, 💡 consejo) y las cifras en verde, ámbar o rojo.

### 5.1 Análisis de finanzas
Selector **mes anterior / mes actual** (el actual cuenta del día 1 a hoy) y cuatro cuadros:

| Cuadro | Qué muestra | Regla |
|---|---|---|
| Presupuesto (50/30/20) | Anillo con lo del mes en tres grupos frente a los ingresos registrados | **Necesidades y gastos fijos** (hasta 50%): lo que se asocia con Vivienda u Obligaciones (§3.4) y los abonos a deudas. **Gastos variables** (hasta 30%): el resto, con las compras con tarjeta por su valor total. **Ahorro e inversión** (mínimo 20%): lo neto que entró al portafolio. No cuentan los pagos a tarjetas ni las transferencias. |
| Ritmo | Ingresos y gastos acumulados día a día | Bien hasta 80% de lo ingresado; atención hasta 100%; alto por encima. En el mes actual proyecta el cierre. |
| Ahorro | Batería con lo neto que entró al portafolio | Aportes, rendimientos y pérdidas (todo lo que sale de un activo). Meta: 20% de los ingresos. |
| Deudas | Cada deuda por pagar con deuda, abono del mes y fecha en que terminarías | Proyección al ritmo del abono del mes, sin intereses. |

El texto también usa: lo que traías en las cuentas de meses anteriores frente a lo que entró y salió en el mes, los pagos fijos pendientes, el ingreso de Perfil, el mes anterior, los gastos hormiga, las compras a cuotas y lo que te deben.

### 5.2 Gastos del mes
Las 5 categorías con más gasto del mes elegido, como barras, con un consejo para cada una de las principales.

### 5.3 Portafolio
Torta con la parte de cada activo y un análisis del mes actual:
- **Dinero disponible:** el de las cuentas, separado en lo que traías de meses anteriores y lo que queda del mes. Ahorro y fondo de emergencia son el último recurso; la inversión es intocable.
- **Fondo de emergencia:** meta de 6 meses del total del Presupuesto.

---

## 6. Menú (☰)

| Opción | Detalle |
|---|---|
| **Perfil → Ingresos** | Hasta 4 aportantes: Principal y Persona 2 a 4. Con más de uno con ingreso, la app pasa a modo compartido. |
| **Perfil → Método de reparto** | **Proporcional (%)** según ingresos o **Partes iguales**. Define cuánto le toca al Principal de cada gasto compartido. |
| **Perfil → Método de análisis** | **Método 50/30/20** (el único por ahora). |
| **Perfil → Recordatorio** | Notificación diaria "Recuerda registrar tus gastos" a la hora elegida. Solo llega si ese día no hubo cambios. |
| **Modo visual** | Claro / Oscuro. |
| **Tema de colores** | Azul, Verde, Amarillo o Rosado. |
| **Ocultar saldos** | Visible / Oculto. |
| **Moneda base** | COP o USD. |
| **Tutorial** | Guía paso a paso con capturas, en 5 secciones. |
| **Respaldo de datos** | Exportar respaldo **JSON** (se puede restaurar), **Importar** un respaldo (se valida y se pide confirmación), exportar resumen **Excel** y **Restablecer** (borra todo, con confirmación). En Android abre el menú Compartir. |
| **Acerca de** | Nombre, versión, desarrollador y nota de privacidad. |

---

## 7. Cálculos principales (`services/financeCalculations.ts`)

- **Proporción del Principal** en gastos compartidos (`ratioPrincipal`): proporcional = ingreso del Principal ÷ ingreso total; partes iguales = 1 ÷ número de aportantes. Un gasto individual cuenta al 100%.
- **Presupuesto:** parte del Principal de cada gasto de Vivienda y de cada cuota de Obligaciones (`obligationMonthlyAmount`), más el pago del mes de cada tarjeta.
- **Conversión:** `convertToBase` usa la tasa USD/COP vigente.
- **Fechas:** `parsePurchaseDate` acepta ISO (con hora), dd/mm/aaaa, aaaa-mm-dd, fechas en español y marcas de tiempo del id.

---

## 8. Arquitectura y datos

### 8.1 Estructura
```
src/
  App.tsx                       Pantalla de inicio, ventanas de sección, menú y botón Atrás
  context/
    FinanceContext.tsx          Estado global, operaciones y guardado automático
    ThemeContext.tsx            Modo claro/oscuro y tema de colores
  models/finance.ts             Tipos de datos
  services/
    movementService.ts          Registrar, revertir y editar movimientos (funciones puras, con pruebas)
    financeCalculations.ts      Presupuesto, tarjetas, cuotas, conversión y fechas
    financialAdvisorService.ts  Datos del análisis de finanzas
    analyticsService.ts         Gasto por categoría
    categoryPredictor.ts        Detector de categorías
    registroVoz.ts              Interpretación de un movimiento dictado
    dictadoService.ts           Dictado por voz (Whisper en el teléfono)
    aprendizajeDictado.ts       Lo aprendido de las correcciones al dictado
    textoDifuso.ts              Comparación tolerante de palabras
    storageService.ts           Guardar/cargar, respaldo JSON y Excel
    dataValidation.ts           Validación y migración de datos guardados o importados
    reminderService.ts          Recordatorio diario (notificaciones locales)
    currencyService.ts          Tasa del dólar en vivo
    fileExportService.ts        Entrega de archivos (Compartir en Android / descarga en navegador)
    defaultData.ts              Datos iniciales
    idService.ts                Generador de ids
  components/ui/                Componentes reutilizables (calculadora, selector, íconos, ventanas, menú, ayuda)
  features/
    inicio/                     Pantalla de inicio
    cuentas/                    Cuentas
    movimientos/                Lista de movimientos y ventana para registrar
    deudas/                     Deudas
    presupuesto/                Resumen del presupuesto
    vivienda_obligaciones/      Vivienda y Obligaciones
    tarjetas/                   Tarjetas de crédito
    portafolio/                 Portafolio
    analisis/                   Carrusel de análisis, torta y textos de análisis
    ajustes/                    Perfil, tema, respaldo, Acerca de y Tutorial
android/app/src/main/java/…/dictado/  Plugin nativo de dictado (Whisper)
public/tutorial/                Capturas del tutorial
```

### 8.2 Almacenamiento local

| Clave | Contenido |
|---|---|
| `app_finanzas_data_v7` | Todos los datos financieros (`AppFinanceData`) |
| `app_theme` | `light` / `dark` |
| `app_accent` | `azul` / `verde` / `amarillo` / `rosado` |
| `app_hide_balances` | `true` / `false` |
| `app_reminder` | `{ enabled, time }` |
| `app_last_activity` | Último día con cambios (para el recordatorio) |
| `app_aprendizaje_dictado_v1` | Lo aprendido de las correcciones al dictado |

- Los datos se guardan en cada cambio. Si el guardado falla, aparece un aviso rojo que invita a exportar un respaldo.
- Al cargar o importar, `validateFinanceData` comprueba la estructura, normaliza los números y quita los campos retirados en versiones anteriores.

### 8.3 Trazabilidad de movimientos
Cada movimiento guarda lo que realmente aplicó (`sourceApplied`, `destApplied`, `cardPaymentId`, `installmentAllocations`, `clearedCutoff`) para revertirlo con exactitud al eliminarlo o editarlo. Los registros antiguos sin estos campos se revierten con la lógica heredada.

### 8.4 Versión
Se usa MAJOR.MINOR.PATCH (`package.json` y `android/app/build.gradle`): PATCH para correcciones, MINOR para funciones o cambios visibles nuevos y MAJOR para rediseños grandes o cambios en los datos. Cada APK entregada sube la versión y el `versionCode`.
