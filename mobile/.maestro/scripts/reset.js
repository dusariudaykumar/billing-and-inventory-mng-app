// Runs in Maestro's JavaScript engine at the start of every flow: same data, normal network, no update offered.
const control = typeof CONTROL_URL !== 'undefined' ? CONTROL_URL : 'http://127.0.0.1:3521';
const response = http.post(control + '/reset', { body: '' });
if (response.status !== 200) throw new Error('Test reset failed with ' + response.status + ': ' + response.body);
