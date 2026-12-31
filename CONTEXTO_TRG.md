# CONTEXTO_TRG — Guía de Arquitectura y Estado del Proyecto

## 1. Misión y reglas de negocio
TRG es una aplicación móvil personal para llevar un **control de gastos real y preciso**.

Reglas contables obligatorias (no romper):
- **Saldo disponible real:** suma el `balance` acumulado de todas las cuentas activas (`is_active`). Nunca se reinicia al cambiar de mes.
- **Flujo mensual:** `Ingresos`, `Gastos`, la gráfica de categorías y los presupuestos se calculan únicamente dentro del periodo `year`/`month` seleccionado.
- **Transferencias entre cuentas:** se almacenan en `transactions` como doble asiento (salida y entrada) con `is_transfer = true` y el mismo UUID `transfer_group_id`. Afectan el saldo de cada cuenta, pero **siempre** se excluyen de resúmenes mensuales y presupuestos (`where('is_transfer', false)`). Al eliminar cualquiera de los dos registros se deben eliminar ambos.
- **Presupuestos (`budgets`):** sin `SoftDeletes`, llave única `(user_id, category_id, year, month)`. Estados: `ok` (`< 80%`), `warning` (`80% – 100%`), `exceeded` (`> 100%`).

## 2. Stack técnico y estructura
Repositorio monorepo con dos carpetas principales:
- `backend/`: Laravel (`API v1`), Laravel Sanctum, MySQL.
- `mobile/`: React Native, Expo, TypeScript, gestor de paquetes `pnpm`.
- Librerías UI/móvil en uso: `expo-secure-store`, `expo-linear-gradient`, `react-native-reanimated`, `react-native-safe-area-context`, `lucide-react-native`.
- Integración externa existente: Atajo de iOS que registra movimientos contra la API.

## 3. Convenciones de diseño (UI)
- Soporte automático claro/oscuro con `useColorScheme()`.
- Color de acento: `#F59E0B` (`ON_ACCENT: #0A0A0A`).
- Fondos: oscuro `#000000` / claro `#FAFAFA`.
- Tarjetas: contraste oscuro `#121214` (hero/resumen) y `#141416` (tarjetas estándar).
- Mantener los textos de la interfaz en español (`es-MX`) y estilo consistente con `DashboardScreen.tsx`.

## 4. Mapa de archivos clave

### Backend (`backend/`)
- `app/Http/Controllers/Api/V1/ProfileController.php` — `PATCH /api/v1/profile` y `DELETE /api/v1/profile`.
- `app/Http/Controllers/Api/V1/TransferController.php` — `POST /api/v1/transfers`.
- `app/Http/Controllers/Api/V1/SummaryController.php` — excluye `is_transfer = true` en `$totals` y `$byCategory`.
- `app/Http/Controllers/Api/V1/TransactionController.php` — `destroy()` borra ambos asientos si existe `transfer_group_id`.
- `AccountController.php` — mantiene `withSum` sin filtrar `is_transfer`.
- `app/Http/Controllers/Api/V1/BudgetController.php` — CRUD de presupuestos + `POST /api/v1/budgets/copy-previous`.
- `app/Models/Transaction.php`, `app/Models/Budget.php`, `app/Models/User.php`.
- `routes/api.php` — rutas protegidas bajo `auth:sanctum`.

### Frontend (`mobile/`)
- `src/types/trg.ts` — `Transaction` (`is_transfer?`, `transfer_group_id?`), `BudgetStatus`, `BudgetItem`, `BudgetsResponse`.
- `src/context/AuthContext.tsx` — `restoreSession`, `login`, `register`, `logout`, `updateUser`, `clearLocalSession` (usa `TOKEN_KEY = 'trg_token'`).
- `src/api/client.ts` — cliente HTTP Bearer (debe coincidir con `TOKEN_KEY`).
- `src/components/BottomNav.tsx` — 5 pestañas: `Inicio`, `Movs`, `Límites`, `Metas`, `Catálogos` (oculta en `profile`).
- `src/screens/DashboardScreen.tsx` — saldo real acumulado, botón `Transferir`, acceso a perfil desde avatar, alerta de presupuestos, últimos 5 movimientos con `⇄`, modal de transferencia y modal rápido de movimiento.
- `src/screens/ProfileScreen.tsx` — edición de perfil, contraseña y eliminación de cuenta.
- `src/screens/BudgetsScreen.tsx` — límites mensuales, alertas y copia del mes anterior.
- `src/screens/TransactionsScreen.tsx`, `SavingGoalsScreen.tsx`, `CatalogScreen.tsx`, `LoginScreen.tsx`, `RegisterScreen.tsx`.
- `App.tsx` — navegación y `dashboardRefreshKey` para recargar `DashboardScreen` al volver a Inicio.

## 5. Estado real conocido
- **Confirmado funcionando:** saldo real acumulado en Dashboard y transferencias por doble asiento (migración, `Transaction`, `TransferController`, `SummaryController`, borrado emparejado en `TransactionController`).
- **Entregado / pendiente de validar en el código real:** `ProfileController` + `ProfileScreen` + `AuthContext` (`updateUser` / `clearLocalSession`), módulo completo de `budgets` (`create_budgets_table`, `Budget`, `User::budgets`, `BudgetController`, `BudgetsScreen`), `BottomNav` de 5 pestañas, `App.tsx` con `dashboardRefreshKey` y última versión consolidada de `DashboardScreen.tsx`.

## 6. Pendientes priorizados
1. **Validación y seguridad:** verificar coincidencia exacta de `TOKEN_KEY` entre `AuthContext.tsx` y `client.ts`; revisar `cascadeOnDelete()` en todas las FK hacia `users`; endurecer `TransferController` validando `is_active = true` en ambas cuentas; comprobar migración y endpoints de `budgets`.
2. **Consistencia UX y limpieza:** alinear `TransactionsScreen.tsx` con `DashboardScreen.tsx` (solo cuentas activas en altas, categorías separadas estrictamente por `is_expense`, soporte visual/borrado de transferencias `⇄`); quitar botones decorativos de Apple/Google y enlaces muertos de Terms/Privacy en `LoginScreen.tsx` y `RegisterScreen.tsx`; reemplazar input manual de fecha/hora por `@react-native-community/datetimepicker`.
3. **Nuevas funciones:** exportación a CSV desde `ProfileScreen.tsx` y módulo de gastos fijos/recurrentes.
4. **Pulido menor:** creación rápida de categoría desde el modal de movimientos, selector de fecha en transferencias (el backend ya acepta `occurred_at`), retirar prop sin uso `onOpenGoals` en `DashboardScreen.tsx`, y validar compatibilidad del Atajo de iOS con `is_transfer = false`.

## 7. Reglas para trabajar con el agente
- Siempre inspecciona el código real del repositorio antes de asumir que un archivo coincide con este documento.
- **No** modifiques archivos fuera del alcance de la tarea actual.
- **No** ejecutes comandos destructivos de base de datos (`migrate:fresh`, `db:wipe`, etc.) sin confirmación explícita.
- Usa `pnpm` en `mobile/` (no `npm` ni `yarn`).
- Al terminar una tarea, resume archivos tocados y pasos exactos de prueba.
