// Runs in Maestro's JavaScript engine. ACTION picks what to do; the other env values are its inputs.
// Network and update actions go to netctl.mjs; "other device" changes and checks go straight to the backend.
const control = typeof CONTROL_URL !== 'undefined' ? CONTROL_URL : 'http://127.0.0.1:3521';
const backend = typeof BACKEND_URL !== 'undefined' ? BACKEND_URL : 'http://127.0.0.1:3221';
const storeCode = typeof STORE_CODE !== 'undefined' ? STORE_CODE : 'SRD-01';

function call(method, url, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const options = { headers: headers, body: body === undefined ? undefined : JSON.stringify(body) };
  const response = method === 'GET' ? http.get(url, options) : method === 'PUT' ? http.put(url, options) : method === 'DELETE' ? http.delete(url, options) : http.post(url, options);
  const payload = response.body ? json(response.body) : {};
  if (response.status >= 300 || payload.success === false) {
    throw new Error(method + ' ' + url + ' failed with ' + response.status + ': ' + (payload.message || response.body));
  }
  return payload.data;
}

function session() {
  const token = call('POST', backend + '/api/auth', { email: 'review@example.test', password: 'Review@12345' }).token;
  const store = call('GET', backend + '/api/stores', undefined, token).filter((each) => each.code === storeCode)[0];
  return { token: token, query: '?storeId=' + store._id };
}

function findItem(s, name) {
  const items = call('GET', backend + '/api/inventory' + s.query + '&limit=100&search=' + encodeURIComponent(name), undefined, s.token).items;
  const item = items.filter((each) => each.name === name)[0];
  if (!item) throw new Error('No stock item named ' + name + '.');
  return item;
}

function findBill(s, invoiceNumber) {
  const sales = call('GET', backend + '/api/sales' + s.query + '&limit=100&sort=invoiceDate', undefined, s.token).sales;
  const bill = sales.filter((each) => each.invoiceNumber === invoiceNumber)[0];
  if (!bill) throw new Error('No bill numbered ' + invoiceNumber + '.');
  return { bill: bill, count: sales.length };
}

function controlCall(path) {
  const response = http.post(control + path, { body: '' });
  if (response.status !== 200) throw new Error('Control ' + path + ' failed: ' + response.body);
}

const actions = {
  'net-down': () => controlCall('/mode/down'),
  'net-pass': () => controlCall('/mode/pass'),
  'net-badtoken': () => controlCall('/mode/badtoken'),
  'net-dropreply': () => controlCall('/mode/dropreply'),
  'mongo-pause': () => controlCall('/mongo/pause'),
  'mongo-unpause': () => controlCall('/mongo/unpause'),
  'update-newer': () => controlCall('/update/newer'),
  'update-missing': () => controlCall('/update/missing'),
  'create-store': () => {
    const s = session();
    call('POST', backend + '/api/stores', { name: NAME, code: CODE, address: 'Test address', contactDetails: { phone: '9000000000', email: 'empty@example.test' } }, s.token);
  },
  'create-item': () => {
    const s = session();
    call('POST', backend + '/api/inventory' + s.query, { name: NAME, units: UNITS, sellingPrice: Number(PRICE), purchasePrice: Number(BUYING_PRICE), quantity: Number(QUANTITY) }, s.token);
  },
  'rename-item': () => {
    const s = session();
    const item = findItem(s, NAME);
    call('PUT', backend + '/api/inventory' + s.query + '&id=' + item._id, { name: NEW_NAME, updatedAt: item.updatedAt }, s.token);
  },
  'reprice-item': () => {
    const s = session();
    const item = findItem(s, NAME);
    call('PUT', backend + '/api/inventory' + s.query + '&id=' + item._id, { sellingPrice: Number(PRICE), updatedAt: item.updatedAt }, s.token);
  },
  'delete-item': () => {
    const s = session();
    call('DELETE', backend + '/api/inventory' + s.query + '&id=' + findItem(s, NAME)._id, undefined, s.token);
  },
  'note-bill': () => {
    const s = session();
    const bill = findBill(s, INVOICE).bill;
    call('PUT', backend + '/api/sales' + s.query + '&id=' + bill._id, { notes: NOTE, updatedAt: bill.updatedAt }, s.token);
  },
  'delete-bill': () => {
    const s = session();
    call('DELETE', backend + '/api/sales' + s.query + '&id=' + findBill(s, INVOICE).bill._id, undefined, s.token);
  },
  'assert-stock': () => {
    const quantity = findItem(session(), NAME).quantity;
    if (String(quantity) !== String(QUANTITY)) throw new Error(NAME + ' has ' + quantity + ' in stock, expected ' + QUANTITY + '.');
  },
  'assert-price': () => {
    const price = findItem(session(), NAME).sellingPrice;
    if (String(price) !== String(PRICE)) throw new Error(NAME + ' sells at ' + price + ', expected ' + PRICE + '.');
  },
  'assert-bill-count': () => {
    const s = session();
    const count = call('GET', backend + '/api/sales' + s.query + '&limit=100', undefined, s.token).sales.length;
    if (String(count) !== String(COUNT)) throw new Error('The store has ' + count + ' bills, expected ' + COUNT + '.');
  },
  'assert-bill-line': () => {
    const bill = findBill(session(), INVOICE).bill;
    const line = bill.items.filter((each) => each.name === NAME)[0];
    if (!line || String(line.sellingPrice) !== String(PRICE)) {
      throw new Error('Bill ' + INVOICE + ' line ' + NAME + ' is ' + JSON.stringify(line) + ', expected price ' + PRICE + '.');
    }
  },
  'assert-bill-due': () => {
    const bill = findBill(session(), INVOICE).bill;
    if (String(bill.dueAmount) !== String(DUE) || bill.status !== STATUS) {
      throw new Error('Bill ' + INVOICE + ' is ' + bill.status + ' with ' + bill.dueAmount + ' due, expected ' + STATUS + ' with ' + DUE + '.');
    }
  },
  'assert-customer': () => {
    const s = session();
    const customers = call('GET', backend + '/api/customers' + s.query + '&limit=100&search=' + encodeURIComponent(NAME), undefined, s.token);
    const list = customers.customers || customers.items || customers;
    const matches = list.filter((each) => each.companyName === NAME || each.name === NAME).length;
    if (matches > 1) throw new Error(matches + ' customers named ' + NAME + '; a save made more than one.');
    const found = matches > 0;
    if (String(found) !== (typeof EXISTS === 'undefined' ? 'true' : EXISTS)) throw new Error('Customer ' + NAME + ' exists: ' + found + '.');
  },
  'assert-item': () => {
    const s = session();
    const items = call('GET', backend + '/api/inventory' + s.query + '&limit=100&search=' + encodeURIComponent(NAME), undefined, s.token).items;
    const named = items.filter((each) => each.name === NAME);
    if (named.length > 1) throw new Error(named.length + ' stock items named ' + NAME + '; a save made more than one.');
    const item = named[0];
    const exists = typeof EXISTS === 'undefined' ? 'true' : EXISTS;
    if (String(!!item) !== exists) throw new Error('Stock item ' + NAME + ' exists: ' + !!item + '.');
    if (item && typeof UNITS !== 'undefined' && item.units !== UNITS) throw new Error(NAME + ' is sold by ' + item.units + ', expected ' + UNITS + '.');
    if (item && typeof QUANTITY !== 'undefined' && String(item.quantity) !== String(QUANTITY)) throw new Error(NAME + ' has ' + item.quantity + ', expected ' + QUANTITY + '.');
  },
};

if (!actions[ACTION]) throw new Error('Unknown ACTION ' + ACTION + '.');
actions[ACTION]();
