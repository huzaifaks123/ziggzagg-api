const form = document.querySelector('form');
const label = document.querySelector('#status');
fetch('/ready').then(async response => {
  if (!response.ok) throw Error();
  label.textContent = (await response.json()).mode === 'demo' ? '● Demo · temporary storage' : '● MySQL ready';
}).catch(() => label.textContent = 'API unavailable');
form.onsubmit = async event => {
  event.preventDefault();
  const button = form.querySelector('button');
  const output = form.querySelector('output');
  button.disabled = true;
  output.textContent = 'Submitting…';
  try {
    const response = await fetch('/api/tickets', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    const data = await response.json();
    if (!response.ok) return output.textContent = data.error;
    output.textContent = (data.mode === 'demo' ? 'Temporary ticket ' : 'Ticket saved · ') + data.id;
    form.reset();
  } catch { output.textContent = 'Could not confirm submission. Check the API.'; }
  finally { button.disabled = false; }
};
