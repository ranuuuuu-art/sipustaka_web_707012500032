import { useEffect, useState } from 'react'
import {
  BookOpen, Search, Plus, PenLine, Trash2, LogOut,
  Library, BookmarkCheck, UserRound, X, CheckCircle2,
  RotateCcw, Upload, AlertCircle, BookMarked
} from 'lucide-react'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'

async function request(path, options = {}) {
  const token = localStorage.getItem('sipustaka_token')
  const isFormData = options.body instanceof FormData
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (data.errors) {
      const firstErr = Object.values(data.errors).flat()[0]
      throw new Error(firstErr || data.message || 'Validasi gagal')
    }
    throw new Error(Array.isArray(data.message) ? data.message.join(', ') : (data.message || 'Terjadi kesalahan pada server'))
  }
  return data
}

export default function App() {
  const [books, setBooks] = useState([])
  const [loans, setLoans] = useState([])
  const [user, setUser] = useState(null)
  const [tab, setTab] = useState('books')
  const [search, setSearch] = useState('')
  const [authModal, setAuthModal] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [bookModal, setBookModal] = useState(false)
  const [editingBook, setEditingBook] = useState(null)
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' })
  const [bookForm, setBookForm] = useState({ title: '', author: '', publisher: '', year: '2026', stock: '5', cover: null, remove_cover: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function flash(msg) {
    setNotice(msg)
    setTimeout(() => setNotice(''), 3000)
  }

  async function loadBooks() {
    try {
      const data = await request('/books')
      setBooks(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e.message)
    }
  }

  async function loadLoans() {
    if (!localStorage.getItem('sipustaka_token')) {
      setLoans([])
      return
    }
    try {
      const data = await request('/loans')
      setLoans(Array.isArray(data) ? data : [])
    } catch {}
  }

  async function loadUser() {
    if (!localStorage.getItem('sipustaka_token')) return
    try {
      const me = await request('/auth/me')
      setUser(me)
      loadLoans()
    } catch {
      localStorage.removeItem('sipustaka_token')
      setUser(null)
    }
  }

  useEffect(() => {
    loadBooks()
    loadUser()
  }, [])

  async function handleAuth(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (authMode === 'register') {
        await request('/auth/register', { method: 'POST', body: JSON.stringify(authForm) })
        setAuthMode('login')
        setAuthForm({ ...authForm, password: '' })
        flash('Registrasi berhasil! Silakan login.')
      } else {
        const res = await request('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: authForm.email, password: authForm.password })
        })
        localStorage.setItem('sipustaka_token', res.access_token)
        setUser(res.user)
        setAuthModal(false)
        setAuthForm({ name: '', email: '', password: '' })
        await loadLoans()
        flash(`Selamat datang, ${res.user.name}!`)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleLogout() {
    try {
      await request('/auth/logout', { method: 'POST' })
    } catch {}
    localStorage.removeItem('sipustaka_token')
    setUser(null)
    setLoans([])
    setTab('books')
    flash('Berhasil logout.')
  }

  function openBookModal(book = null) {
    if (!user) {
      setAuthMode('login')
      setAuthModal(true)
      return
    }
    setEditingBook(book)
    setBookForm({
      title: book?.title || '',
      author: book?.author || '',
      publisher: book?.publisher || '',
      year: book?.year ? String(book.year) : '2026',
      stock: book?.stock !== undefined ? String(book.stock) : '5',
      cover: null,
      remove_cover: false
    })
    setError('')
    setBookModal(true)
  }

  async function saveBook(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('title', bookForm.title)
      fd.append('author', bookForm.author)
      if (bookForm.publisher) fd.append('publisher', bookForm.publisher)
      if (bookForm.year) fd.append('year', bookForm.year)
      if (bookForm.stock !== '') fd.append('stock', bookForm.stock)
      if (bookForm.cover) fd.append('cover', bookForm.cover)
      if (editingBook) {
        fd.append('_method', 'PATCH')
        if (bookForm.remove_cover) fd.append('remove_cover', '1')
      }

      await request(editingBook ? `/books/${editingBook.id}` : '/books', {
        method: 'POST',
        body: fd
      })
      setBookModal(false)
      await loadBooks()
      flash(editingBook ? 'Data buku diperbarui!' : 'Buku berhasil ditambahkan!')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteBook(id) {
    if (!window.confirm('Yakin ingin menghapus buku ini?')) return
    try {
      await request(`/books/${id}`, { method: 'DELETE' })
      await loadBooks()
      await loadLoans()
      flash('Buku berhasil dihapus.')
    } catch (e) {
      flash(e.message)
    }
  }

  async function borrowBook(bookId) {
    if (!user) {
      setAuthMode('login')
      setAuthModal(true)
      return
    }
    try {
      await request('/loans', {
        method: 'POST',
        body: JSON.stringify({ book_id: bookId })
      })
      await loadBooks()
      await loadLoans()
      flash('Buku berhasil dipinjam!')
    } catch (e) {
      flash(e.message)
    }
  }

  async function returnBook(loanId) {
    try {
      await request(`/loans/${loanId}`, {
        method: 'POST',
        body: JSON.stringify({ _method: 'PATCH', status: 'Dikembalikan' })
      })
      await loadBooks()
      await loadLoans()
      flash('Buku berhasil dikembalikan!')
    } catch (e) {
      flash(e.message)
    }
  }

  async function deleteLoan(loanId) {
    if (!window.confirm('Hapus riwayat peminjaman ini?')) return
    try {
      await request(`/loans/${loanId}`, { method: 'DELETE' })
      await loadBooks()
      await loadLoans()
      flash('Data peminjaman dihapus.')
    } catch (e) {
      flash(e.message)
    }
  }

  const filteredBooks = books.filter(b =>
    `${b.title} ${b.author} ${b.publisher || ''}`.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="layout">
      <header className="navbar">
        <div className="nav-inner">
          <div className="brand" onClick={() => setTab('books')}>
            <div className="brand-badge"><Library size={20} /></div>
            <span>Si<b>Pustaka</b> <small>NestJS</small></span>
          </div>

          <nav className="nav-tabs">
            <button className={tab === 'books' ? 'active' : ''} onClick={() => setTab('books')}>
              <BookOpen size={16} /> Katalog Buku
            </button>
            {user && (
              <button className={tab === 'loans' ? 'active' : ''} onClick={() => setTab('loans')}>
                <BookmarkCheck size={16} /> Peminjaman Saya ({loans.length})
              </button>
            )}
          </nav>

          <div className="nav-actions">
            {user ? (
              <>
                <button className="btn-primary" onClick={() => openBookModal()}>
                  <Plus size={16} /> Tambah Buku
                </button>
                <div className="user-chip">
                  <UserRound size={15} />
                  <span>{user.name}</span>
                  <button className="icon-btn" title="Logout" onClick={handleLogout}><LogOut size={16} /></button>
                </div>
              </>
            ) : (
              <>
                <button className="btn-ghost" onClick={() => { setAuthMode('login'); setError(''); setAuthModal(true) }}>Login</button>
                <button className="btn-primary" onClick={() => { setAuthMode('register'); setError(''); setAuthModal(true) }}>Register</button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="container">
        <section className="hero">
          <div>
            <span className="pill">REST API NESTJS + TYPEORM + MYSQL</span>
            <h1>Perpustakaan Digital Modern</h1>
            <p>Kelola katalog buku, sampul digital, dan peminjaman koleksi secara real-time.</p>
          </div>
          <div className="stats">
            <div className="stat-card">
              <b>{books.length}</b>
              <span>Total Koleksi Buku</span>
            </div>
            <div className="stat-card">
              <b>{loans.filter(l => l.status === 'Dipinjam').length}</b>
              <span>Sedang Dipinjam</span>
            </div>
          </div>
        </section>

        {tab === 'books' ? (
          <section>
            <div className="toolbar">
              <h2>Daftar Koleksi Buku</h2>
              <div className="search-input">
                <Search size={16} />
                <input
                  placeholder="Cari judul, penulis, atau penerbit..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
            </div>

            {filteredBooks.length === 0 ? (
              <div className="empty">
                <BookMarked size={36} />
                <h3>Belum ada koleksi buku</h3>
                <p>Login dan klik "Tambah Buku" untuk mulai mengisi katalog perpustakaan.</p>
              </div>
            ) : (
              <div className="book-grid">
                {filteredBooks.map(book => (
                  <div className="book-card" key={book.id}>
                    <div className="book-cover">
                      {book.cover_url ? (
                        <img src={book.cover_url} alt={book.title} />
                      ) : (
                        <div className="cover-placeholder">
                          <BookOpen size={32} />
                          <span>No Cover</span>
                        </div>
                      )}
                      <span className={`stock-badge ${book.stock > 0 ? 'in' : 'out'}`}>
                        Stok: {book.stock}
                      </span>
                    </div>
                    <div className="book-body">
                      <div className="book-meta">{book.publisher || 'Umum'} • {book.year}</div>
                      <h3>{book.title}</h3>
                      <p className="author">Penulis: {book.author}</p>
                      <p className="uploader">Diinput oleh: {book.user?.name || 'Admin'}</p>

                      <div className="book-footer">
                        <button
                          className="btn-borrow"
                          disabled={book.stock <= 0}
                          onClick={() => borrowBook(book.id)}
                        >
                          {book.stock > 0 ? 'Pinjam Buku' : 'Stok Habis'}
                        </button>

                        {user && Number(book.user_id) === Number(user.id) && (
                          <div className="owner-btns">
                            <button title="Edit Buku" onClick={() => openBookModal(book)}><PenLine size={15} /></button>
                            <button title="Hapus Buku" className="danger" onClick={() => deleteBook(book.id)}><Trash2 size={15} /></button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section>
            <div className="toolbar">
              <h2>Riwayat Peminjaman Saya</h2>
            </div>

            {loans.length === 0 ? (
              <div className="empty">
                <BookmarkCheck size={36} />
                <h3>Belum ada peminjaman</h3>
                <p>Pilih buku dari katalog untuk mulai meminjam.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Judul Buku</th>
                      <th>Penulis</th>
                      <th>Tanggal Pinjam</th>
                      <th>Tanggal Kembali</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.map(loan => (
                      <tr key={loan.id}>
                        <td><b>{loan.book?.title}</b></td>
                        <td>{loan.book?.author}</td>
                        <td>{loan.borrow_date}</td>
                        <td>{loan.return_date || '-'}</td>
                        <td>
                          <span className={`status-pill ${loan.status === 'Dikembalikan' ? 'returned' : 'borrowed'}`}>
                            {loan.status}
                          </span>
                        </td>
                        <td className="action-cell">
                          {loan.status === 'Dipinjam' && (
                            <button className="btn-return" onClick={() => returnBook(loan.id)}>
                              <RotateCcw size={14} /> Kembalikan
                            </button>
                          )}
                          <button className="btn-del-sm" onClick={() => deleteLoan(loan.id)} title="Hapus Peminjaman">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {notice && (
        <div className="toast"><CheckCircle2 size={17} /> {notice}</div>
      )}

      {authModal && (
        <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && setAuthModal(false)}>
          <div className="modal">
            <button className="close" onClick={() => setAuthModal(false)}><X size={18} /></button>
            <h3>{authMode === 'login' ? 'Masuk ke SiPustaka' : 'Daftar Akun Baru'}</h3>
            <form onSubmit={handleAuth} className="form">
              {authMode === 'register' && (
                <label>Nama Lengkap
                  <input required maxLength="100" value={authForm.name} onChange={e => setAuthForm({ ...authForm, name: e.target.value })} placeholder="Nama lengkap..." />
                </label>
              )}
              <label>Email
                <input required type="email" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} placeholder="email@example.com" />
              </label>
              <label>Password
                <input required minLength="8" type="password" value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} placeholder="Minimal 8 karakter" />
              </label>
              {error && <div className="err"><AlertCircle size={15} /> {error}</div>}
              <button className="btn-primary full" disabled={busy}>
                {busy ? 'Memproses...' : (authMode === 'login' ? 'Login Sekarang' : 'Daftar Akun')}
              </button>
            </form>
            <p className="switch">
              {authMode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
              <button type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setError('') }}>
                {authMode === 'login' ? 'Daftar di sini' : 'Login'}
              </button>
            </p>
          </div>
        </div>
      )}

      {bookModal && (
        <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && setBookModal(false)}>
          <div className="modal">
            <button className="close" onClick={() => setBookModal(false)}><X size={18} /></button>
            <h3>{editingBook ? 'Edit Data Buku' : 'Tambah Buku Baru'}</h3>
            <form onSubmit={saveBook} className="form">
              <label>Judul Buku *
                <input required maxLength="200" value={bookForm.title} onChange={e => setBookForm({ ...bookForm, title: e.target.value })} placeholder="Misal: Clean Code" />
              </label>
              <label>Penulis *
                <input required maxLength="150" value={bookForm.author} onChange={e => setBookForm({ ...bookForm, author: e.target.value })} placeholder="Misal: Robert C. Martin" />
              </label>
              <div className="row2">
                <label>Penerbit
                  <input value={bookForm.publisher} onChange={e => setBookForm({ ...bookForm, publisher: e.target.value })} placeholder="Nama penerbit" />
                </label>
                <label>Tahun Terbit
                  <input type="number" value={bookForm.year} onChange={e => setBookForm({ ...bookForm, year: e.target.value })} />
                </label>
              </div>
              <label>Stok Tersedia
                <input type="number" min="0" value={bookForm.stock} onChange={e => setBookForm({ ...bookForm, stock: e.target.value })} />
              </label>
              <label>Sampul Buku (JPG/JPEG/PNG, maks 2 MB)
                <div className="file-box">
                  <Upload size={16} />
                  <input type="file" accept=".jpg,.jpeg,.png" onChange={e => setBookForm({ ...bookForm, cover: e.target.files[0] || null })} />
                </div>
              </label>
              {editingBook?.cover_url && (
                <label className="checkbox-row">
                  <input type="checkbox" checked={bookForm.remove_cover} onChange={e => setBookForm({ ...bookForm, remove_cover: e.target.checked })} />
                  <span>Hapus sampul lama</span>
                </label>
              )}
              {error && <div className="err"><AlertCircle size={15} /> {error}</div>}
              <button className="btn-primary full" disabled={busy}>
                {busy ? 'Menyimpan...' : (editingBook ? 'Simpan Perubahan' : 'Simpan Buku')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
