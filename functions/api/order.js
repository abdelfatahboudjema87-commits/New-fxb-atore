
// Cloudflare Pages Function
// File: functions/api/order.js
// Required secret: RESEND_API_KEY

const STORE_EMAIL = "abdelfatahboudjema87@gmail.com";
const FROM_EMAIL = "FXB Store <onboarding@resend.dev>";

export async function onRequestPost({ request, env }) {
  try {
    // Check email service configuration
    if (!env.RESEND_API_KEY) {
      return Response.json(
        { error: "خدمة استقبال الطلبات غير مفعّلة. يرجى إعداد RESEND_API_KEY في Cloudflare." },
        { status: 503 }
      );
    }

    // Read order
    const order = await request.json();

    // Validate customer information
    if (
      !order ||
      typeof order.fullName !== "string" ||
      order.fullName.trim().length < 3 ||
      !/^0[567][0-9]{8}$/.test(String(order.phone || "")) ||
      !Array.isArray(order.products) ||
      order.products.length === 0 ||
      !order.wilaya ||
      !["home", "desk"].includes(order.delivery)
    ) {
      return Response.json(
        { error: "بيانات الطلب غير مكتملة أو غير صحيحة." },
        { status: 400 }
      );
    }

    // Validate products
    for (const product of order.products) {
      const id = Number(product.id);

      if (
        !Number.isInteger(id) ||
        id < 1 ||
        id > 27 ||
        typeof product.name !== "string" ||
        !product.name.trim()
      ) {
        return Response.json(
          { error: "يوجد منتج غير صالح في الطلب." },
          { status: 400 }
        );
      }
    }

    // Prepare order details
    const count = order.products.length;
    const giftCount = Math.floor(count / 2);

    const details = [
      "🛍️ طلب جديد — FXB Store",
      "",
      `الاسم واللقب: ${order.fullName.trim()}`,
      `رقم الهاتف: ${order.phone}`,
      `الولاية: ${order.wilaya}`,
      `طريقة التوصيل: ${
        order.delivery === "home"
          ? "للمنزل"
          : "للمكتب (Stop Desk)"
      }`,
      order.delivery === "home"
        ? `العنوان: ${order.address || "غير محدد"}`
        : "",
      "",
      "المنتجات:",
      ...order.products.map(
        (p, i) => `${i + 1}. ${p.name}`
      ),
      "",
      `عدد القطع: ${count}`,
      `الهدايا المجانية: ${giftCount}`,
      `سعر المنتجات: ${Number(order.itemsPrice) || 0} دج`,
      `سعر التوصيل: ${Number(order.shippingPrice) || 0} دج`,
      `المجموع النهائي: ${Number(order.total) || 0} دج`,
      "",
      "— FXB Store"
    ].filter(Boolean).join("\n");

    // Send email using Resend
    const response = await fetch(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: [STORE_EMAIL],
          subject: `طلب جديد من FXB - ${order.fullName.trim()}`,
          text: details
        })
      }
    );

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      return Response.json(
        {
          error: "فشل إرسال الطلب إلى البريد الإلكتروني.",
          details: result
        },
        { status: 502 }
      );
    }

    // Confirm successful email submission
    return Response.json({
      ok: true,
      message: "تم إرسال الطلب بنجاح.",
      id: result.id
    });

  } catch (error) {
    return Response.json(
      { error: "حدث خطأ أثناء معالجة الطلب." },
      { status: 500 }
    );
  }
}

