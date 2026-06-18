import { useEffect, useMemo, useState } from 'react'
import { api } from './api'

const emptyForm = {
  title: '',
  author: '',
  isbn: '',
  description: '',
  copies_total: 1,
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('library_token') || '')
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const loadUser = async () => {
      if (!token) {
        setLoading(false)
        return
      }

      try {
        const me = await api.me(token)
        setUser(me)
      } catch (err) {
        localStorage.removeItem('library_token')
        setToken('')
        setUser(null)
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    loadUser()
  }, [token])

  const isAuthenticated = !!token && !!user

  const handleLogin = async (email, password) => {
    setError('')
    const result = await api.login(email, password)
    localStorage.setItem('library_token', result.access_token)
    setToken(result.access_token)
    setUser(result.user)
  }

  const handleLogout = async () => {
    try {
      if (token) {
        await api.logout(token)
      }
    } catch {
      // clear session even if logout request fails
    } finally {
      localStorage.removeItem('library_token')
      setToken('')
      setUser(null)
    }
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Library Management System</p>
          <h1>Login, logout, admin tools, and student services in one place.</h1>
          <p className="hero-copy">
            Manage books, users, and borrowing activity with role-based access.
          </p>
        </div>
        {isAuthenticated ? (
          <button className="btn secondary" onClick={handleLogout}>Logout</button>
        ) : null}
      </header>

      {error ? <div className="alert">{error}</div> : null}

      {loading ? (
        <div className="panel center">Loading session...</div>
      ) : !isAuthenticated ? (
        <LoginCard onLogin={handleLogin} />
      ) : user.role === 'admin' ? (
        <AdminDashboard token={token} user={user} onLogout={handleLogout} />
      ) : (
        <StudentDashboard token={token} user={user} onLogout={handleLogout} />
      )}
    </div>
  )
}

function LoginCard({ onLogin }) {
  const [email, setEmail] = useState('admin@library.com')
  const [password, setPassword] = useState('Admin123!')
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState('')

  const submit = async event => {
    event.preventDefault()
    setLoading(true)
    setFormError('')
    try {
      await onLogin(email, password)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel login-panel">
      <h2>Sign in</h2>
      <p>Use the seeded admin or student account.</p>
      <form onSubmit={submit} className="form-grid">
        <label>
          Email
          <input value={email} onChange={e => setEmail(e.target.value)} type="email" />
        </label>
        <label>
          Password
          <input value={password} onChange={e => setPassword(e.target.value)} type="password" />
        </label>
        {formError ? <div className="alert">{formError}</div> : null}
        <button className="btn primary" disabled={loading} type="submit">
          {loading ? 'Signing in...' : 'Login'}
        </button>
      </form>
      <div className="credential-grid">
        <CredentialCard title="Admin" email="admin@library.com" password="Admin123!" />
        <CredentialCard title="Student" email="student@library.com" password="Student123!" />
      </div>
    </section>
  )
}

function CredentialCard({ title, email, password }) {
  return (
    <div className="credential-card">
      <strong>{title}</strong>
      <span>{email}</span>
      <span>{password}</span>
    </div>
  )
}

function AdminDashboard({ token, user, onLogout }) {
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [books, setBooks] = useState([])
  const [loans, setLoans] = useState([])
  const [message, setMessage] = useState('')
  const [form, setForm] = useState(emptyForm)

  const load = async () => {
    const [overviewData, usersData, booksData, loansData] = await Promise.all([
      api.adminOverview(token),
      api.adminUsers(token),
      api.adminBooks(token),
      api.adminLoans(token),
    ])
    setOverview(overviewData)
    setUsers(usersData)
    setBooks(booksData)
    setLoans(loansData)
  }

  useEffect(() => {
    load().catch(err => setMessage(err.message))
  }, [token])

  const submitBook = async event => {
    event.preventDefault()
    setMessage('')
    await api.createBook(token, { ...form, copies_total: Number(form.copies_total) })
    setForm(emptyForm)
    setMessage('Book created successfully')
    await load()
  }

  return (
    <div className="dashboard-grid">
      <section className="panel dashboard-header">
        <div>
          <p className="eyebrow">Admin panel</p>
          <h2>Welcome, {user.name}</h2>
          <p>Manage books, users, and borrowing records.</p>
        </div>
        <button className="btn secondary" onClick={onLogout}>Logout</button>
      </section>

      {message ? <div className="alert success">{message}</div> : null}

      <section className="stats-grid">
        <StatCard title="Users" value={overview?.total_users ?? '—'} />
        <StatCard title="Books" value={overview?.total_books ?? '—'} />
        <StatCard title="Available Copies" value={overview?.available_books ?? '—'} />
        <StatCard title="Active Loans" value={overview?.active_loans ?? '—'} />
      </section>

      <section className="panel">
        <h3>Add new book</h3>
        <form onSubmit={submitBook} className="form-grid two-col">
          <label>
            Title
            <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          </label>
          <label>
            Author
            <input value={form.author} onChange={e => setForm({ ...form, author: e.target.value })} />
          </label>
          <label>
            ISBN
            <input value={form.isbn} onChange={e => setForm({ ...form, isbn: e.target.value })} />
          </label>
          <label>
            Copies
            <input
              type="number"
              min="1"
              value={form.copies_total}
              onChange={e => setForm({ ...form, copies_total: e.target.value })}
            />
          </label>
          <label className="span-2">
            Description
            <textarea
              rows="3"
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <button className="btn primary span-2" type="submit">Create Book</button>
        </form>
      </section>

      <section className="panel">
        <h3>Books</h3>
        <Table
          columns={["Title", "Author", "ISBN", "Available"]}
          rows={books.map(book => [book.title, book.author, book.isbn, `${book.copies_available}/${book.copies_total}`])}
        />
      </section>

      <section className="panel">
        <h3>Active users</h3>
        <Table
          columns={["Name", "Email", "Role"]}
          rows={users.map(item => [item.name, item.email, item.role])}
        />
      </section>

      <section className="panel">
        <h3>Loans</h3>
        <Table
          columns={["User", "Book", "Borrowed", "Returned"]}
          rows={loans.map(loan => [
            loan.user.name,
            loan.book.title,
            new Date(loan.borrowed_at).toLocaleDateString(),
            loan.returned_at ? new Date(loan.returned_at).toLocaleDateString() : 'No',
          ])}
        />
      </section>
    </div>
  )
}

function StudentDashboard({ token, user, onLogout }) {
  const [books, setBooks] = useState([])
  const [loans, setLoans] = useState([])
  const [message, setMessage] = useState('')

  const load = async () => {
    const [booksData, loansData] = await Promise.all([api.books(token), api.myLoans(token)])
    setBooks(booksData)
    setLoans(loansData)
  }

  useEffect(() => {
    load().catch(err => setMessage(err.message))
  }, [token])

  const borrow = async bookId => {
    setMessage('')
    await api.borrowBook(token, bookId)
    setMessage('Book borrowed successfully')
    await load()
  }

  const returnLoan = async loanId => {
    setMessage('')
    await api.returnBook(token, loanId)
    setMessage('Book returned successfully')
    await load()
  }

  return (
    <div className="dashboard-grid">
      <section className="panel dashboard-header">
        <div>
          <p className="eyebrow">Student panel</p>
          <h2>Welcome, {user.name}</h2>
          <p>Browse books and manage your loans.</p>
        </div>
        <button className="btn secondary" onClick={onLogout}>Logout</button>
      </section>

      {message ? <div className="alert success">{message}</div> : null}

      <section className="panel">
        <h3>Available books</h3>
        <div className="card-list">
          {books.map(book => (
            <article className="book-card" key={book.id}>
              <div>
                <h4>{book.title}</h4>
                <p>{book.author}</p>
                <small>{book.isbn}</small>
              </div>
              <div className="book-meta">
                <span>{book.copies_available} available</span>
                <button
                  className="btn primary"
                  onClick={() => borrow(book.id)}
                  disabled={book.copies_available <= 0}
                >
                  Borrow
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="panel">
        <h3>My loans</h3>
        <div className="card-list">
          {loans.map(loan => (
            <article className="loan-card" key={loan.id}>
              <div>
                <h4>{loan.book.title}</h4>
                <p>Borrowed on {new Date(loan.borrowed_at).toLocaleDateString()}</p>
                <small>{loan.returned_at ? 'Returned' : 'Active'}</small>
              </div>
              {!loan.returned_at ? (
                <button className="btn secondary" onClick={() => returnLoan(loan.id)}>
                  Return
                </button>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

function StatCard({ title, value }) {
  return (
    <div className="stat-card">
      <span>{title}</span>
      <strong>{value}</strong>
    </div>
  )
}

function Table({ columns, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{columns.map(column => <th key={column}>{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>No records found.</td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}

export default App
