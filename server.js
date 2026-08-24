const express = require("express");
const session = require("express-session");
const cors = require("cors");
const path = require("path");
const https = require("https");
const { createClient } = require("@supabase/supabase-js");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

app.use(session({
    secret: "sayko-vip-secret-2026",
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));

/* =========================================
   🗄️ ربط قاعدة البيانات (Supabase Service Role)
============================================ */
const SUPABASE_URL = process.env.SUPABASE_URL || "https://kakofhgzpgspsyslesxn.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtha29maGd6cGdzcHN5c2xlc3huIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTgwMjQ4NiwiZXhwIjoyMDk3Mzc4NDg2fQ.oTjp-9uSi8dpHBZrFZaiEqbQwYU8_wbHbdTe_FXfGHs";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// دالة تأمين البيانات لمنع أخطاء الـ Smali في التطبيق
const fixVal = (v) => v === null || v === undefined ? "0" : String(v).trim();

/* =========================================
   🔑 صفحات الأدمن وتسجيل الدخول
============================================ */

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.post("/admin-login", (req, res) => {
    const { password } = req.body;
    if (password === "sayko2026") {
        req.session.authenticated = true;
        res.redirect("/admin");
    } else {
        res.redirect("/?error=1");
    }
});

app.get("/admin", (req, res) => {
    if (!req.session.authenticated) return res.redirect("/");
    res.sendFile(path.join(__dirname, "public", "admin-panel.html"));
});

/* =========================================
   🛠️ أزرار ووظائف لوحة التحكم (Admin Panel API)
============================================ */

// 1️⃣ زر إضافة حساب جديد (إدخال يدوي لرقم الحساب أو تسلسلي)
app.post("/api/reg", async (req, res) => {
    const { name, pass, bal, account_number } = req.body;
    
    let acc = account_number ? String(account_number).trim() : null;

    // في حال عدم إدخال رقم حساب، يتم استخدام رقم متسلسل تلقائي
    if (!acc) {
        const { data: lastUser } = await supabase
            .from("profiles")
            .select("account_number_short")
            .order("id", { ascending: false })
            .limit(1)
            .maybeSingle();

        acc = lastUser && !isNaN(lastUser.account_number_short) 
            ? (parseInt(lastUser.account_number_short) + 1).toString() 
            : "1000001";
    }

    const { data, error } = await supabase.from("profiles").insert([{ 
        full_name: name, 
        account_number_short: acc, 
        password: pass, 
        balance: parseFloat(bal) || 0 
    }]);

    if (error) return res.json({ status: "failed", message: error.message });
    res.json({ status: "success", acc });
});

// 2️⃣ زر تعديل الرصيد
app.post("/api/admin/update_balance", async (req, res) => {
    const { account_number_short, balance } = req.body;
    
    const { error } = await supabase
        .from("profiles")
        .update({ balance: parseFloat(balance) })
        .eq("account_number_short", account_number_short);

    if (error) return res.json({ status: "failed", message: error.message });
    res.json({ status: "success" });
});

// 3️⃣ زر جلب قائمة المستخدمين
app.get("/api/admin/users", async (req, res) => {
    const { data: users, error } = await supabase.from("profiles").select("*");
    if (error) return res.json({ status: "failed", users: [] });
    res.json({ status: "success", users });
});

// 4️⃣ زر حذف حساب
app.post("/api/admin/delete_user", async (req, res) => {
    const { account_number_short } = req.body;
    const { error } = await supabase.from("profiles").delete().eq("account_number_short", account_number_short);
    
    if (error) return res.json({ status: "failed" });
    res.json({ status: "success" });
});

/* =========================================
   📲 مسارات التطبيق (Smali Compatible)
============================================ */

app.all(["/api/login"], async (req, res) => {
    const acc = req.body.account_number || req.query.account_number || req.body.p1 || req.query.p1;
    const pass = req.body.password || req.query.password;

    if (!acc || !pass) return res.json({ status: "failed", message: "بيانات ناقصة" });

    const { data: user } = await supabase.from("profiles").select("*").eq("account_number_short", acc).maybeSingle();

    if (!user || user.password !== pass) return res.json({ status: "failed" });

    res.json({
        status: "success",
        success: true,
        p2: fixVal(user.full_name), 
        p3: fixVal(user.balance),
        full_name: fixVal(user.full_name),
        balance: fixVal(user.balance),
        username: fixVal(user.full_name)
    });
});

app.all(["/api/fetch_account_details"], async (req, res) => {
    const acc = req.body.account_number_short || req.query.account_number_short || req.body.p1;
    const { data: user } = await supabase.from("profiles").select("*").eq("account_number_short", acc).maybeSingle();

    if (!user) return res.json({ status: "failed" });

    const b = fixVal(user.balance);
    res.json({
        status: "success",
        success: true,
        p2: fixVal(user.full_name),
        p3: b,
        data: {
            account_number_full: acc + "02",
            full_name: fixVal(user.full_name),
            balance: b,
            available_balance: b,
            current_balance: b,
            currency: "SDG"
        }
    });
});

// مسار الاستعلام السريع عن الاسم
app.all(["/api/get_name"], async (req, res) => {
    const acc = req.body.p1 || req.query.p1;
    const { data: user } = await supabase.from("profiles").select("full_name").eq("account_number_short", acc).maybeSingle();
    if (user) {
        res.json({ status: "success", p2: fixVal(user.full_name), full_name: fixVal(user.full_name) });
    } else {
        res.json({ status: "failed" });
    }
});

// مسار التحويل بين الحسابات
app.all(["/api/update_balance"], async (req, res) => {
    const { sender, receiver, amount } = req.body;
    const amt = parseFloat(amount);

    if (!sender || !receiver || isNaN(amt) || amt <= 0) {
        return res.json({ status: "failed", message: "بيانات غير صالحة" });
    }

    const { data: sUser } = await supabase.from("profiles").select("balance").eq("account_number_short", sender).maybeSingle();
    const { data: rUser } = await supabase.from("profiles").select("balance").eq("account_number_short", receiver).maybeSingle();

    if (!sUser || !rUser || sUser.balance < amt) {
        return res.json({ status: "failed", message: "الرصيد غير كافٍ أو الحساب غير موجود" });
    }

    await supabase.from("profiles").update({ balance: sUser.balance - amt }).eq("account_number_short", sender);
    await supabase.from("profiles").update({ balance: rUser.balance + amt }).eq("account_number_short", receiver);

    res.json({ status: "success" });
});

app.get("/logout", (req, res) => { req.session.destroy(); res.redirect("/"); });

/* =========================================
   🔄 نظام إرسال الطلبات الآلي (Self-Ping & Keep-Alive)
============================================ */

const targetHost = process.env.RENDER_EXTERNAL_URL || "https://sayko-pro-1.onrender.com";

setInterval(() => {
    // 1. طلب للرئيسية لضمان استيقاظ الخادم
    https.get(targetHost, (res) => {
        console.log(`[Keep-Alive] Main page status: ${res.statusCode}`);
    }).on("error", (err) => {
        console.error("[Keep-Alive Error]:", err.message);
    });

}, 4 * 60 * 1000); // تنشيط كل 4 دقائق تلقائياً

app.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ السيرفر يعمل بكفاءة مع نظام توليد الحسابات وسكربت التنشيط الآلي`);
});
