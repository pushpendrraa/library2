const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function request(path, { token, method = 'GET', body } = {}) {
  const headers = {}
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.detail || 'Request failed')
  }
  return data
}

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  logout: token => request('/auth/logout', { method: 'POST', token }),
  me: token => request('/auth/me', { token }),
  books: token => request('/books', { token }),
  myLoans: token => request('/loans/me', { token }),
  borrowBook: (token, bookId) => request(`/loans/borrow/${bookId}`, { method: 'POST', token }),
  returnBook: (token, loanId) => request(`/loans/${loanId}/return`, { method: 'POST', token }),
  adminOverview: token => request('/admin/overview', { token }),
  adminUsers: token => request('/admin/users', { token }),
  adminBooks: token => request('/admin/books', { token }),
  createBook: (token, payload) => request('/admin/books', { method: 'POST', token, body: payload }),
  adminLoans: token => request('/admin/loans', { token }),
}
