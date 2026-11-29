
const products = window.FXB_PRODUCTS;
const shipping = window.FXB_SHIPPING;

const chosen = new Set();
const $ = s => document.querySelector(s);

const money = n => Number(n).toLocaleString('en-US') + ' دج';
const grid = $('#products');

products.forEach(p => {
  const card = document.createElement('article');
  card.className = 'product';

  card.innerHTML = `
    <span class="badge">FXB COLLECTION</span>
    <button class="product-image-button" type="button"
      data-image="${p.id}"
      aria-label="عرض ${p.name} بحجم كبير">
      <img loading="lazy" src="${p.image}" alt="${p.name}">
    </button>
    <div class="product-info">
      <h3>${p.name}</h3>
      <p>اختيار أنيق من مجموعة FXB</p>
      <div class="price-row">
        <span class="price">${money(2600)}</span>
        <button class="choose" type="button" data-id="${p.id}">
          اختاري المنتج
        </button>
      </div>
    </div>
  `;

  grid.appendChild(card);
});

Object.keys(shipping).forEach(w => {
  $('#wilaya').add(new Option(w, w));
});

function totals() {
  const count = chosen.size;
  const pairs = Math.floor(count / 2);
  const singles = count % 2;

  const items = (pairs * 4900) + (singles * 2600);

  const wilaya = $('#wilaya').value;
  const type = $('#delivery').value;

  const ship = wilaya
    ? shipping[wilaya][type === 'home' ? 0 : 1]
    : null;

  $('#itemsPrice').textContent = money(items);
  $('#shippingPrice').textContent =
    ship === null ? '—' : money(ship);

  $('#grandTotal').textContent =
    ship === null ? '—' : money(items + ship);

  $('#selectedBox').innerHTML = count
    ? `<b>${count} منتج مختار</b> — ${
        [...chosen].map(id => 'موديل ' + String(id).padStart(2, '0')).join('، ')
      }<br>عدد الهدايا المجانية: ${Math.floor(count / 2)}`
    : 'مازال ما اخترتش منتج';

  return {
    count,
    items,
    ship,
    total: ship === null ? null : items + ship
  };
}

grid.addEventListener('click', e => {
  const b = e.target.closest('[data-id]');
  if (!b) return;

  const id = Number(b.dataset.id);

  if (chosen.has(id)) {
    chosen.delete(id);
    b.textContent = 'اختاري المنتج';
    b.classList.remove('selected');
  } else {
    chosen.add(id);
    b.textContent = 'تم الاختيار ✓';
    b.classList.add('selected');
  }

  totals();
});

$('#wilaya').addEventListener('change', totals);

$('#delivery').addEventListener('change', () => {
  const home = $('#delivery').value === 'home';

  $('#addressWrap').style.display = home ? 'block' : 'none';
  $('#address').required = home;

  totals();
});

$('#delivery').dispatchEvent(new Event('change'));
totals();

// Product image modal
const imageModal = $('#imageModal');
const modalImage = $('#modalImage');
const modalCaption = $('#modalCaption');

grid.addEventListener('click', e => {
  const trigger = e.target.closest('[data-image]');
  if (!trigger) return;

  const product = products.find(
    p => p.id === Number(trigger.dataset.image)
  );

  if (!product) return;

  modalImage.src = product.image;
  modalCaption.textContent = product.name;

  imageModal.classList.add('open');
  imageModal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
});

function closeImageModal() {
  imageModal.classList.remove('open');
  imageModal.setAttribute('aria-hidden', 'true');
  modalImage.src = '';
  document.body.style.overflow = '';
}

imageModal.querySelector('.modal-close')
  .addEventListener('click', closeImageModal);

imageModal.addEventListener('click', e => {
  if (e.target === imageModal) closeImageModal();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeImageModal();
});

// Order submission by email
$('#orderForm').addEventListener('submit', async e => {
  e.preventDefault();

  const status = $('#status');
  status.className = 'status';
  status.textContent = '';

  const form = e.currentTarget;
const f = new FormData(form);
  const phone = f.get('phone').trim();
  const confirm = f.get('phoneConfirm').trim();
  const t = totals();

  if (!t.count) {
    status.className = 'status error';
    status.textContent =
      'اختاري نظارة واحدة على الأقل قبل تأكيد الطلب.';
    return;
  }

  if (!/^0[567][0-9]{8}$/.test(phone)) {
    status.className = 'status error';
    status.textContent =
      'رقم الهاتف غير صحيح. لازم يتكوّن من 10 أرقام ويبدأ بـ05 أو 06 أو 07.';
    return;
  }

  if (phone !== confirm) {
    status.className = 'status error';
    status.textContent =
      'رقم الهاتف وتأكيده ماهمش متطابقين.';
    return;
  }

  if (!f.get('wilaya') || t.ship === null) {
    status.className = 'status error';
    status.textContent =
      'اختاري الولاية وطريقة التوصيل.';
    return;
  }

  if (
    f.get('delivery') === 'home' &&
    !f.get('address').trim()
  ) {
    status.className = 'status error';
    status.textContent =
      'اكتبي البلدية والعنوان بالتفصيل للتوصيل للمنزل.';
    return;
  }

  const payload = {
    fullName: f.get('fullName').trim(),
    phone,
    wilaya: f.get('wilaya'),
    delivery: f.get('delivery'),
    address: f.get('address').trim(),

    productIds: [...chosen],

    products: products
      .filter(p => chosen.has(p.id))
      .map(p => ({
        id: p.id,
        name: p.name,
        image: new URL(p.image, location.href).href
      })),

    giftCount: Math.floor(t.count / 2),
    itemsPrice: t.items,
    shippingPrice: t.ship,
    total: t.total
  };

  const btn = $('#submitBtn');
  btn.disabled = true;
  btn.textContent = 'جاري إرسال الطلب...';

  try {
    const res = await fetch('/api/order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      let errorMessage = data.error || 'تعذّر إرسال الطلب إلى البريد الإلكتروني.';

      if (data.details) {
        const detail = typeof data.details === 'string'
          ? data.details
          : JSON.stringify(data.details);

        errorMessage += ' التفاصيل: ' + detail;
      }

      throw new Error(errorMessage);
    }

    status.className = 'status';
    status.textContent =
      'تم إرسال الطلب بنجاح إلى خدمة البريد الإلكتروني. سنتحقق من وصوله إلى إدارة FXB.';

    form.reset();
    chosen.clear();

    grid.querySelectorAll('.choose').forEach(b => {
      b.textContent = 'اختاري المنتج';
      b.classList.remove('selected');
    });

    $('#delivery').dispatchEvent(new Event('change'));
    totals();

  } catch (err) {
    status.className = 'status error';

    status.textContent =
      err.message === 'Failed to fetch'
        ? 'تعذّر الاتصال بخدمة استقبال الطلبات. تحقّق من الإنترنت وحاول مجدداً.'
        : err.message;

  } finally {
    btn.disabled = false;
    btn.textContent = 'تأكيد الطلب';
  }
});
