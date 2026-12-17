const router = require("express").Router();
const controller = require("../controllers/canvasController");
const { authMiddleware } = require("../middlewares/authMiddleware");

router.use(authMiddleware);
router.param("id", (req, res, next, id) => {
  if (!/^[a-f0-9]{24}$/.test(id)) return res.status(400).json({ error: "Invalid board ID." });
  next();
});
router.post("/create", controller.createCanvas);
router.get("/list", controller.getUserCanvases);
router.get("/load/:id", controller.loadCanvas);
router.put("/rename/:id", controller.rename);
router.get("/members/:id", controller.members);
router.put("/share/:id", controller.shareCanvas);
router.put("/unshare/:id", controller.unshareCanvas);
router.delete("/delete/:id", controller.deleteCanvas);

module.exports = router;
