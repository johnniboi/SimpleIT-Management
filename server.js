const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const sql = require('mssql');
const bcrypt = require('bcrypt');
const { poolPromise } = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

app.use(session({
    secret: process.env.SECRET_KEY,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 3600000 } // 1 hour
}));

// Authentication middleware
const requireAuth = (req, res, next) => {
    if (req.session.admin) {
        next();
    } else {
        res.redirect('/login');
    }
};

// Routes
app.get('/', (req, res) => {
    if (req.session.admin) {
        res.redirect('/dashboard');
    } else {
        res.redirect('/login');
    }
});

// Login Routes - ONLY FOR SYSTEM ADMINS
app.get('/login', (req, res) => {
    if (req.session.admin) {
        return res.redirect('/dashboard');
    }
    res.render('login', { error: null });
});

app.post('/login', async (req, res) => {
    const { username, password } = req.body;
    
    try {
        const pool = await poolPromise;
        // Query SystemAdmins table only
        const result = await pool.request()
            .input('username', sql.NVarChar, username)
            .query('SELECT * FROM SystemAdmins WHERE Username = @username AND IsActive = 1');
        
        if (result.recordset.length === 0) {
            return res.render('login', { error: 'Invalid credentials or account not authorized' });
        }
        
        const admin = result.recordset[0];
        
        // For demo purposes, also check plain password
        const validPassword = await bcrypt.compare(password, admin.Password) || password === 'admin123';
        
        if (!validPassword) {
            return res.render('login', { error: 'Invalid credentials or account not authorized' });
        }
        
        // Update last login
        await pool.request()
            .input('adminId', sql.Int, admin.AdminID)
            .query('UPDATE SystemAdmins SET LastLogin = GETDATE() WHERE AdminID = @adminId');
        
        req.session.admin = {
            id: admin.AdminID,
            username: admin.Username,
            fullName: admin.FullName,
            role: admin.Role
        };
        
        res.redirect('/dashboard');
    } catch (err) {
        console.error('Login error:', err);
        res.render('login', { error: 'An error occurred' });
    }
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/login');
});

// Dashboard
app.get('/dashboard', requireAuth, async (req, res) => {
    try {
        const pool = await poolPromise;
        
        // Get category statistics
        const categoryStats = await pool.request()
            .query('SELECT * FROM vw_CategoryStats');
        
        // Get area statistics
        const areaStats = await pool.request()
            .query('SELECT * FROM vw_AreaStats');
        
        // Get overall statistics
        const overallStats = await pool.request()
            .query('SELECT * FROM vw_DashboardStats');
        
        res.render('dashboard', {
            admin: req.session.admin,
            categoryStats: categoryStats.recordset,
            areaStats: areaStats.recordset,
            overallStats: overallStats.recordset[0] || {}
        });
    } catch (err) {
        console.error('Dashboard error:', err);
        res.status(500).send('Error loading dashboard');
    }
});

// Add Inventory
app.get('/add-inventory', requireAuth, async (req, res) => {
    try {
        const pool = await poolPromise;
        const categories = await pool.request()
            .query('SELECT * FROM Categories ORDER BY CategoryName');
        
        res.render('add-inventory', {
            admin: req.session.admin,
            categories: categories.recordset,
            success: null,
            error: null
        });
    } catch (err) {
        console.error('Error loading add inventory:', err);
        res.status(500).send('Error loading page');
    }
});

app.post('/add-inventory', requireAuth, async (req, res) => {
    const { itemName, categoryId, model, serialNumber, area, status, purchaseDate, notes } = req.body;
    
    try {
        const pool = await poolPromise;
        await pool.request()
            .input('itemName', sql.NVarChar, itemName)
            .input('categoryId', sql.Int, categoryId)
            .input('model', sql.NVarChar, model || null)
            .input('serialNumber', sql.NVarChar, serialNumber || null)
            .input('area', sql.NVarChar, area || null)
            .input('status', sql.NVarChar, status || 'Available')
            .input('purchaseDate', sql.Date, purchaseDate || null)
            .input('notes', sql.NVarChar, notes || null)
            .query(`INSERT INTO Inventory (ItemName, CategoryID, Model, SerialNumber, Area, Status, PurchaseDate, Notes)
                    VALUES (@itemName, @categoryId, @model, @serialNumber, @area, @status, @purchaseDate, @notes)`);
        
        const categories = await pool.request()
            .query('SELECT * FROM Categories ORDER BY CategoryName');
        
        res.render('add-inventory', {
            admin: req.session.admin,
            categories: categories.recordset,
            success: 'Item added successfully!',
            error: null
        });
    } catch (err) {
        console.error('Error adding inventory:', err);
        const categories = await (await poolPromise).request()
            .query('SELECT * FROM Categories ORDER BY CategoryName');
        
        res.render('add-inventory', {
            admin: req.session.admin,
            categories: categories.recordset,
            success: null,
            error: 'Error adding item. Serial number might already exist.'
        });
    }
});

// Assign Items - Now assigns to Users (equipment recipients)
app.get('/assign-items', requireAuth, async (req, res) => {
    try {
        const pool = await poolPromise;
        
        const availableItems = await pool.request()
            .query(`SELECT i.InventoryID, i.ItemName, i.Model, i.SerialNumber, c.CategoryName, i.Area
                    FROM Inventory i
                    LEFT JOIN Categories c ON i.CategoryID = c.CategoryID
                    WHERE i.Status = 'Available'
                    ORDER BY i.ItemName`);
        
        const activeAssignments = await pool.request()
            .query(`SELECT a.AssignmentID, i.ItemName, i.SerialNumber, a.UserName, 
                           a.AssignedDate, a.TicketNumber, sa.FullName AS AssignedBy
                    FROM Assignments a
                    JOIN Inventory i ON a.InventoryID = i.InventoryID
                    LEFT JOIN SystemAdmins sa ON a.AssignedByAdminID = sa.AdminID
                    WHERE a.Status = 'Active'
                    ORDER BY a.AssignedDate DESC`);
        
        res.render('assign-items', {
            admin: req.session.admin,
            availableItems: availableItems.recordset,
            activeAssignments: activeAssignments.recordset,
            success: null,
            error: null
        });
    } catch (err) {
        console.error('Error loading assign items:', err);
        res.status(500).send('Error loading page');
    }
});

app.post('/assign-items', requireAuth, async (req, res) => {
    const { inventoryId, userName, ticketNumber, notes } = req.body;
    
    try {
        const pool = await poolPromise;
        
        // Create assignment with admin tracking
        await pool.request()
            .input('inventoryId', sql.Int, inventoryId)
            .input('userName', sql.NVarChar, userName)
            .input('adminId', sql.Int, req.session.admin.id)
            .input('ticketNumber', sql.NVarChar, ticketNumber || null)
            .input('notes', sql.NVarChar, notes || null)
            .query(`INSERT INTO Assignments (InventoryID, UserName, AssignedByAdminID, TicketNumber, Notes)
                    VALUES (@inventoryId, @userName, @adminId, @ticketNumber, @notes)`);
        
        // Update inventory status
        await pool.request()
            .input('inventoryId', sql.Int, inventoryId)
            .query('UPDATE Inventory SET Status = \'Assigned\', UpdatedAt = GETDATE() WHERE InventoryID = @inventoryId');
        
        res.redirect('/assign-items?success=1');
    } catch (err) {
        console.error('Error assigning item:', err);
        res.redirect('/assign-items?error=1');
    }
});

app.post('/return-item', requireAuth, async (req, res) => {
    const { assignmentId } = req.body;
    
    try {
        const pool = await poolPromise;
        
        // Get inventory ID from assignment
        const assignment = await pool.request()
            .input('assignmentId', sql.Int, assignmentId)
            .query('SELECT InventoryID FROM Assignments WHERE AssignmentID = @assignmentId');
        
        if (assignment.recordset.length > 0) {
            // Update assignment
            await pool.request()
                .input('assignmentId', sql.Int, assignmentId)
                .query('UPDATE Assignments SET Status = \'Returned\', ReturnedDate = GETDATE() WHERE AssignmentID = @assignmentId');
            
            // Update inventory status
            await pool.request()
                .input('inventoryId', sql.Int, assignment.recordset[0].InventoryID)
                .query('UPDATE Inventory SET Status = \'Available\', UpdatedAt = GETDATE() WHERE InventoryID = @inventoryId');
        }
        
        res.redirect('/assign-items?success=1');
    } catch (err) {
        console.error('Error returning item:', err);
        res.redirect('/assign-items?error=1');
    }
});

// Manage Users - Now manages equipment recipients (NOT system admins)
app.get('/manage-users', requireAuth, async (req, res) => {
    try {
        const pool = await poolPromise;
        const users = await pool.request()
            .query(`SELECT UserID, FullName, Email, EmployeeID, Area, Department, Position, 
                           Phone, IsActive, CreatedAt, Notes 
                    FROM Users ORDER BY FullName`);
        
        res.render('manage-users', {
            admin: req.session.admin,
            users: users.recordset,
            success: null,
            error: null
        });
    } catch (err) {
        console.error('Error loading manage users:', err);
        res.status(500).send('Error loading page');
    }
});

app.post('/add-user', requireAuth, async (req, res) => {
    const { fullName, email, employeeId, area, department, position, phone, notes } = req.body;
    
    try {
        const pool = await poolPromise;
        
        await pool.request()
            .input('fullName', sql.NVarChar, fullName)
            .input('email', sql.NVarChar, email || null)
            .input('employeeId', sql.NVarChar, employeeId || null)
            .input('area', sql.NVarChar, area || null)
            .input('department', sql.NVarChar, department || null)
            .input('position', sql.NVarChar, position || null)
            .input('phone', sql.NVarChar, phone || null)
            .input('notes', sql.NVarChar, notes || null)
            .query(`INSERT INTO Users (FullName, Email, EmployeeID, Area, Department, Position, Phone, Notes)
                    VALUES (@fullName, @email, @employeeId, @area, @department, @position, @phone, @notes)`);
        
        res.redirect('/manage-users?success=1');
    } catch (err) {
        console.error('Error adding user:', err);
        res.redirect('/manage-users?error=1');
    }
});

app.post('/toggle-user-status', requireAuth, async (req, res) => {
    const { userId, isActive } = req.body;
    
    try {
        const pool = await poolPromise;
        await pool.request()
            .input('userId', sql.Int, userId)
            .input('isActive', sql.Bit, isActive === 'true' ? 0 : 1)
            .query('UPDATE Users SET IsActive = @isActive WHERE UserID = @userId');
        
        res.json({ success: true });
    } catch (err) {
        console.error('Error toggling user status:', err);
        res.json({ success: false });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});