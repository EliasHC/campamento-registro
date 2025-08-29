const express = require("express");
const { Client } = require("pg");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const nodemailer = require("nodemailer");
const multer = require("multer");
const PDFDocument = require("pdfkit");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// EJS
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static("public"));

// Carpeta uploads
const uploadsPath = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsPath)) fs.mkdirSync(uploadsPath, { recursive: true });
app.use("/uploads", express.static(uploadsPath));

// Multer (solo imágenes, 5 MB)
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsPath),
    filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname)),
});
const fileFilter = (req, file, cb) => {
    const ok = /image\/(png|jpe?g|webp|gif|bmp|svg)/i.test(file.mimetype);
    cb(ok ? null : new Error("Solo imágenes"), ok);
};
const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

// PostgreSQL
const client = new Client({
    user: "postgres",
    host: "localhost",
    database: "campamento",
    password: "Maraton.2009",
    port: 5432,
});
client.connect();

// Nodemailer
const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
        user: "campamentolegado13@gmail.com",
        pass: "xrao hwmw jlpx emqp",
    },
});

// Admin
const ADMIN_USER = "admin";
const ADMIN_PASS = "legado2025";

// Vistas
app.get("/", (req, res) => res.render("registro"));

// Registrar participante
app.post("/inscripcion", upload.single("foto"), async(req, res) => {
            try {
                const {
                    nombre_completo,
                    edad,
                    telefono,
                    correo,
                    iglesia,
                    alergias,
                    enfermedades,
                    alegrias,
                    monto_pagado,
                    observaciones
                } = req.body;

                const foto = req.file ? `/uploads/${req.file.filename}` : null;

                // Verificar inscripción existente
                let result = await client.query("SELECT * FROM inscripciones WHERE correo = $1", [correo]);
                let inscrito;

                if (result.rowCount === 0) {
                    const queryInsert = `
                INSERT INTO inscripciones
                (nombre_completo, edad, telefono, correo, iglesia, alergias, enfermedades, alegrias, observaciones)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
                RETURNING *;
            `;
                    const valuesInsert = [nombre_completo, edad, telefono, correo, iglesia, alergias, enfermedades, alegrias, observaciones];
                    const insertResult = await client.query(queryInsert, valuesInsert);
                    inscrito = insertResult.rows[0];
                } else {
                    inscrito = result.rows[0];
                }

                if (monto_pagado && monto_pagado > 0) {
                    await client.query(
                        `INSERT INTO pagos (inscripcion_id, monto_pagado, observaciones, foto) VALUES ($1,$2,$3,$4)`, [inscrito.id, monto_pagado, observaciones || "Abono registrado", foto]
                    );
                }

                // Enviar correo
                const mailOptions = {
                        from: '"Campamento Legado" <campamentolegado13@gmail.com>',
                        to: correo,
                        subject: "✅ Confirmación de Inscripción - Campamento Legado 2025",
                        html: `
<div style="font-family: 'Arial', sans-serif; background-color: #f4f6f9; padding: 20px; color: #333;">
    <div style="max-width: 600px; margin: auto; background: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0px 4px 12px rgba(0,0,0,0.1);">
      <div style="background: linear-gradient(135deg, #0d47a1, #1976d2); color: #fff; padding: 30px; text-align: center;">
        <h1 style="margin: 0; font-size: 26px; letter-spacing: 1px;">Campamento Legado 2025</h1>
        <p style="margin: 5px 0 0; font-size: 16px;">¡Una experiencia que marcará tu vida!</p>
      </div>
      <div style="padding: 30px; text-align: center;">
        <h2 style="color: #0d47a1; margin-bottom: 15px;">¡Hola ${nombre_completo}!</h2>
        <p style="font-size: 16px; line-height: 1.6; margin-bottom: 20px;">
          Nos alegra confirmarte que <strong>tu inscripción al Campamento Legado 2025 ha sido registrada con éxito</strong>.
        </p>
        <div style="background: #f1f5fb; padding: 20px; border-radius: 10px; margin-bottom: 25px;">
          <p style="margin: 0; font-size: 15px; line-height: 1.5;">
            📌 <strong>Tu ID de registro:</strong> <span style="color:#1976d2;">${inscrito.id}</span>
          </p>
          ${foto ? `<p style="margin: 10px 0 0; font-size: 15px;">🖼️ Hemos recibido tu foto correctamente.</p>` 
                  : `<p style="margin: 10px 0 0; font-size: 15px; color:#e53935;">⚠️ No adjuntaste foto.</p>`}
        </div>
        <p style="font-size: 15px; margin-bottom: 25px;">
          Prepárate para tres días llenos de <strong>amistad, adoración, dinámicas, palabra de Dios</strong> y momentos inolvidables.
        </p>
        <a href="https://www.instagram.com/reel/DNA6S8JOcu4/?igsh=b2YxZ2JscTNxYjRn" 
          style="display: inline-block; padding: 12px 20px; background: #1976d2; color: #fff; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 15px;">
          📅 Ver detalles del campamento
        </a>
      </div>
      <div style="background: #0d47a1; color: #fff; text-align: center; padding: 15px; font-size: 13px;">
        <p style="margin: 0;">Campamento Legado 2025 | Iglesia del Nazareno Luz y Vida</p>
        <p style="margin: 5px 0 0;">Este correo ha sido generado automáticamente, no respondas a este mensaje.</p>
      </div>
    </div>
</div>
`
        };
        transporter.sendMail(mailOptions, (error, info) => {
            if (error) console.error("Error al enviar correo:", error);
            else console.log("Correo enviado:", info.response);
        });

        res.render("exito", { inscrito });

    } catch (err) {
        console.error(err);
        res.status(500).send("Error al registrar inscripción/pago");
    }
});

// Login admin
app.post("/admin-login", (req, res) => {
    const { user, pass } = req.body;
    if (user === ADMIN_USER && pass === ADMIN_PASS) {
        res.redirect("/admin");
    } else {
        res.redirect("/?loginError=1");
    }
});

// Middleware admin (opcional, para API)
function adminAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).send("No autorizado");
    const [user, pass] = Buffer.from(authHeader.split(" ")[1], "base64").toString().split(":");
    if (user === ADMIN_USER && pass === ADMIN_PASS) return next();
    return res.status(401).send("Credenciales incorrectas");
}

// Pantalla de admin
app.get("/admin", async(req, res) => {
    try {
        const result = await client.query("SELECT * FROM estado_pagos ORDER BY inscripcion_id DESC");
        res.render("admin", { inscripciones: result.rows });
    } catch (err) {
        console.error(err);
        res.status(500).send("Error al cargar la pantalla de admin");
    }
});

// Ruta lupa: obtener detalles de un inscrito
app.get("/inscripciones/detalles/:id", async(req, res) => {
    const { id } = req.params;
    try {
        // Traer datos de la inscripción
        const inscResult = await client.query(
            `SELECT id AS inscripcion_id, nombre_completo, correo, iglesia
             FROM inscripciones
             WHERE id = $1`, [id]
        );

        if (inscResult.rows.length === 0)
            return res.status(404).json({ error: "Inscripción no encontrada" });

        const inscripcion = inscResult.rows[0];

        // Traer todos los pagos de esa inscripción
        const pagosResult = await client.query(
            `SELECT monto_pagado, fecha_pago, observaciones, foto
             FROM pagos
             WHERE inscripcion_id = $1
             ORDER BY fecha_pago DESC`, [id]
        );

        inscripcion.pagos = pagosResult.rows; // agregamos array de pagos
        res.json(inscripcion);

    } catch (err) {
        console.error("Error al obtener la inscripción:", err);
        res.status(500).json({ error: "Error al obtener la inscripción" });
    }
});

// Generar PDF
app.get("/reporte-pdf", async(req, res) => {
    try {
        const result = await client.query("SELECT * FROM estado_pagos ORDER BY inscripcion_id DESC");
        const doc = new PDFDocument({ margin: 30, size: "A4" });

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", "inline; filename=inscripciones.pdf");

        doc.pipe(res);
        doc.fontSize(20).text("Inscripciones Campamento Legado 2025", { align: "center" });
        doc.moveDown();

        result.rows.forEach(row => {
            doc.fontSize(12)
                .text(`ID: ${row.inscripcion_id}`)
                .text(`Nombre: ${row.nombre_completo}`)
                .text(`Correo: ${row.correo}`)
                .text(`Iglesia: ${row.iglesia}`)
                .text(`Total Pagado: ${row.total_pagado || 0}`)
                .text(`Estado Pago: ${row.estado_pago}`)
                .moveDown();
        });

        doc.end();
    } catch (err) {
        console.error(err);
        res.status(500).send("Error al generar PDF");
    }
});

// Aprobar inscripción
app.post('/inscripciones/aprobar/:id', async(req, res) => {
    const id = req.params.id;
    try {
        const result = await client.query(
            `UPDATE inscripciones SET estado_pago = 'aprobado' WHERE id = $1 RETURNING *`, [id]
        );
        if (result.rowCount === 0) return res.status(404).json({ error: 'Inscripción no encontrada' });
        res.json({ message: 'Inscripción aprobada correctamente' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Error al aprobar la inscripción' });
    }
});

// Iniciar servidor
app.listen(3000, () => console.log("Servidor corriendo en http://localhost:3000"));