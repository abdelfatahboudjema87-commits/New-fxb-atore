// Cloudflare Pages Function: functions/api/order.js
// Configure WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Cloudflare Pages secrets/vars.
// The store destination number remains server-side and is never exposed to the browser.
const ADMIN = "213556386793";
const GRAPH_VERSION = "v23.0";

export async function onRequestPost({ request, env }) {
  try {
    if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
      return Response.json({error:"استقبال الطلبات عبر واتساب غير مفعّل بعد. على إدارة المتجر إضافة WHATSAPP_TOKEN وWHATSAPP_PHONE_NUMBER_ID في إعدادات Cloudflare Pages ثم إعادة النشر."},{status:503});
    }
    const order = await request.json();
    if (!order.fullName || !/^0[567][0-9]{8}$/.test(order.phone) || !Array.isArray(order.products) || !order.products.length || !order.wilaya) {
      return Response.json({error:"بيانات الطلب غير مكتملة أو غير صحيحة."},{status:400});
    }
    // Only allow this site's own numbered product images; do not fetch arbitrary client URLs.
    const origin = new URL(request.url).origin;
    for (const p of order.products) {
      if (!Number.isInteger(Number(p.id)) || Number(p.id)<1 || Number(p.id)>27 || !p.name) {
        return Response.json({error:"يوجد منتج غير صالح في الطلب."},{status:400});
      }
      const image = new URL(p.image);
      if (image.origin !== origin || image.pathname !== `/assets/${String(Number(p.id)).padStart(2,"0")}.jpg`) {
        return Response.json({error:"رابط صورة المنتج غير صالح."},{status:400});
      }
    }
    const count = order.products.length;
    const giftCount = Math.floor(count / 2);
    const summary = [
      "🛍️ طلب جديد — FXB",
      `الاسم واللقب: ${order.fullName}`,
      `الهاتف: ${order.phone}`,
      `الولاية: ${order.wilaya}`,
      `التوصيل: ${order.delivery === "home" ? "للمنزل" : "للمكتب (Stop Desk)"}`,
      order.delivery === "home" ? `العنوان: ${order.address || "غير محدد"}` : "",
      `المنتجات: ${order.products.map(p=>p.name).join("، ")}`,
      `عدد القطع: ${count}`,
      `الهدايا المجانية: ${giftCount}`,
      `سعر المنتجات: ${order.itemsPrice} دج`,
      `سعر التوصيل: ${order.shippingPrice} دج`,
      `المجموع النهائي: ${order.total} دج`,
      "— FXB"
    ].filter(Boolean).join("\n");

    const api = `https://graph.facebook.com/${GRAPH_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}`;
    const sendText = await fetch(`${api}/messages`, {
      method:"POST",
      headers:{Authorization:`Bearer ${env.WHATSAPP_TOKEN}`,"Content-Type":"application/json"},
      body:JSON.stringify({messaging_product:"whatsapp",to:ADMIN,type:"text",text:{preview_url:false,body:summary}})
    });
    const textResult = await sendText.json();
    if (!sendText.ok) return Response.json({error:"فشل إرسال تفاصيل الطلب عبر واتساب.",details:textResult},{status:502});

    // Send every selected product photo as a separate WhatsApp image message.
    for (const product of order.products) {
      const imageResponse = await fetch(product.image);
      if (!imageResponse.ok) continue;
      const imageBlob = await imageResponse.blob();
      const form = new FormData();
      form.append("messaging_product","whatsapp");
      form.append("file",imageBlob,`fxb-product-${String(product.id).padStart(2,"0")}.jpg`);
      const upload = await fetch(`${api}/media`, {
        method:"POST",headers:{Authorization:`Bearer ${env.WHATSAPP_TOKEN}`},body:form
      });
      const media = await upload.json();
      if (!upload.ok || !media.id) continue;
      await fetch(`${api}/messages`, {
        method:"POST",headers:{Authorization:`Bearer ${env.WHATSAPP_TOKEN}`,"Content-Type":"application/json"},
        body:JSON.stringify({messaging_product:"whatsapp",to:ADMIN,type:"image",image:{id:media.id,caption:product.name}})
      });
    }
    return Response.json({ok:true});
  } catch (e) {
    return Response.json({error:"حدث خطأ أثناء معالجة الطلب."},{status:500});
  }
        }
