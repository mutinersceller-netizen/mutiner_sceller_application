# Guion de video (≤ 5 min) · Mútiner Sceller

**Formato:** grabación de pantalla con voz en off. App en español; a los 4:30 se cambia a inglés para mostrar el bilingüismo. Ten abierta una pestaña de HashScan.

---

### 0:00 – 0:25 · Apertura

**Pantalla:** bienvenida con el selector ES/EN.
**Voz:** "Las empresas tienen cash parado y facturas por pagar. Mútiner Sceller invierte ese cash en un instrumento seguro y paga a proveedores con un token respaldado 1:1. Todo lo on-chain que verás es real, en Hedera testnet. Lo simulado está etiquetado."

### 0:25 – 1:30 · Momento 1: detectar

**Pantalla:** elegir **Gestiono mi tesorería** → "Mi Empresa Demo".
- Señalar en la barra superior "Sin movimientos automáticos", Hedera "Conectada" y ENS Sepolia "Conectada".
- KPIs: **$500,000.00** líquidos, **$0.00** invertidos. "Estos números se leen de la cadena cada 5 segundos."
- Tarjeta de propuesta: "Colocar $400,000 y reservar $100,000", el sello **No se ha movido dinero** y la cuenta regresiva de 15:00.
- Abrir **Consultar análisis y fuentes**: los 4 agentes con su nombre ENS resuelto en vivo, el veredicto, el razonamiento y las reglas R1, R2, R3, R8 con ✓.
- Clic en **Ver registro en Hedera**: en HashScan se ve el hash de la propuesta en el topic HCS.

**Voz:** "El LLM solo devuelve un plan tipado, sin direcciones. El motor de políticas decide si es válido."

### 1:30 – 2:30 · Momento 2: aprobar y depositar

**Pantalla:** **Aprobar estrategia de tesorería** → modal con las consecuencias → **Confirmar y ejecutar**.
- Los 5 pasos avanzan en vivo: revalidar → aprobación en HCS → `approve` → `deposit` → ejecución en HCS.
- Al terminar, los KPIs cambian a **$100,000.00** líquidos y **$400,000.00** invertidos, y el rendimiento empieza a correr (+$56.99/día, simulado).
- Abrir la transacción `deposit` en HashScan.

### 2:30 – 3:30 · Momento 3: pagar con token

**Pantalla:** sección de facturas.
- Logística: el record ENS `mutiner.accepts = TKN-USD@296` lleva a la sugerencia "conserva 30 días de float".
- Suministros: su ENS dice `FIAT`, así que la app sugiere fiat.
- **Pagar con token** en Logística. El modal muestra "Se emitirán 15,000 TKN-USD a logistica.proveedores.mutiner.eth (0x…). Tu capital invertido no se mueve."
- Pasos: revalidar → HCS → `mintFor` → HCS. La factura pasa a **Pagado con token ERC20**, con su txId.
- Señalar el KPI: **Capital invertido sigue en $400,000.00**. "Pagaste y tu inversión sigue rindiendo."

### 3:30 – 4:30 · Momento 4: redimir

**Pantalla:** **Cambiar de perfil** → **Recibo pagos y cobros** → `logistica.proveedores.mutiner.eth`. Se resuelve en vivo y se muestra la dirección.
- Saldo **15,000.00 TKN-USD**, "Respaldado 1:1", comprobante con el sello **Verificado en Hedera**.
- **Canjear por transferencia bancaria** → CLABE **** 4821 (simulada) → firmar con MetaMask, o con la firma de demostración.
- Pasos: quemar → verificar el evento `Redeemed` en el mirror node → transferencia bancaria (simulada) → liquidado.
- El saldo baja a **0.00**. El historial muestra **Recibido** y **Liquidado en fiat**, con folio y txId.

### 4:30 – 5:00 · Cierre

**Pantalla:** cambiar a **EN**; toda la UI cambia de idioma. Abrir **Audit log**: proposal, approval, execution y redemption, cada uno con su enlace a HashScan.
**Voz:** "Detectar, aprobar, pagar y redimir: cada paso tiene firma humana y queda auditado en Hedera, y la identidad se resuelve en ENS. Mútiner Sceller."
