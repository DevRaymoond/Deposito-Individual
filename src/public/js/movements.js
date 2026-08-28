(function () {
  const form = document.getElementById('mov-form');
  if (!form) return;

  const typeSelect = document.getElementById('mov-type');
  const productSelect = form.querySelector('select[name="product_id"]');
  const costField = form.querySelector('.field-cost');
  const priceField = form.querySelector('.field-price');
  const destField = form.querySelector('.field-dest');
  const unitCostInput = document.getElementById('unit_cost');
  const unitPriceInput = document.getElementById('unit_price');

  function updateVisibility() {
    const type = typeSelect.value;
    costField.style.display = (type === 'ENTRADA' || type === 'AJUSTE') ? 'flex' : 'none';
    priceField.style.display = (type === 'SAIDA' || type === 'TRANSFERENCIA') ? 'flex' : 'none';
    destField.style.display = (type === 'TRANSFERENCIA') ? 'flex' : 'none';
  }

  function prefillFromProduct() {
    const option = productSelect.selectedOptions[0];
    if (!option) return;
    if (!unitCostInput.value) unitCostInput.value = option.dataset.avgcost || '';
    if (!unitPriceInput.value) unitPriceInput.value = option.dataset.price || '';
  }

  typeSelect.addEventListener('change', updateVisibility);
  productSelect.addEventListener('change', prefillFromProduct);
  updateVisibility();
})();
