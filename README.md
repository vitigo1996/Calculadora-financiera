# Mis Finanzas

Aplicación Android de finanzas personales, sin conexión y sin cuentas de usuario: todos los datos se quedan en el teléfono. Sirve para uso individual o con gastos compartidos entre hasta 4 personas.

El funcionamiento detallado está en [`docs/FUNCIONAMIENTO.md`](docs/FUNCIONAMIENTO.md).

---

## Qué hace

- **Cuentas:** el dinero disponible en efectivo, bancos y apps, con su saldo y la gráfica del saldo total.
- **Movimientos:** gastos, ingresos y transferencias, con categoría automática y **dictado por voz** dentro del teléfono (Whisper, sin internet).
- **Deudas:** lo que debes y lo que te deben; bajan solas con cada abono o cobro.
- **Presupuesto:** Vivienda, Obligaciones y Tarjetas, con cuánto separar en cada quincena (Mitad y Fin de Mes).
- **Tarjetas de crédito:** compras en cuotas, pago del mes, cupo y corte de facturación.
- **Portafolio:** ahorros, inversiones y fondo de emergencia, en pesos o dólares.
- **Análisis:** método 50/30/20, ritmo de gasto, ahorro, proyección de deudas, gastos por categoría y portafolio, con textos que explican cada resultado.
- **Respaldo:** exportar e importar en JSON y resumen en Excel.

---

## Desarrollo

Requisitos: Node 20.

```bash
npm install
npm run dev      # Probar en el navegador
npm test         # Pruebas (vitest)
npm run lint     # ESLint
npm run build    # TypeScript + compilación web
```

## Compilar la APK

### En GitHub Actions (recomendado)
El flujo `.github/workflows/build-apk.yml` compila la APK firmada al subir cambios a `main` o al ejecutarlo a mano desde la pestaña **Actions** (*Run workflow*). La APK queda en el artefacto **MisFinanzas-APK**.

### En el computador (Android Studio)
```bash
npm run build
npx cap sync android
npx cap open android
```
En Android Studio, **Run** con el celular conectado por USB o con un emulador.

## Versión
Se usa MAJOR.MINOR.PATCH en `package.json` y `android/app/build.gradle` (`versionName` y `versionCode`): PATCH para correcciones, MINOR para funciones o cambios visibles nuevos, MAJOR para rediseños grandes o cambios en los datos.

---

## Estructura

```
.github/workflows/   Compilación de la APK
android/             Proyecto Android (Capacitor) y plugin nativo de dictado
docs/                Funcionamiento de la aplicación
public/              Ícono y capturas del tutorial
src/
  components/ui/     Componentes reutilizables
  context/           Estado global y tema
  features/          Pantallas: inicio, cuentas, movimientos, deudas, presupuesto,
                     vivienda_obligaciones, tarjetas, portafolio, analisis, ajustes
  models/            Tipos de datos
  services/          Cálculos, movimientos, análisis, dictado, almacenamiento
```
