package com.myhome.tvlauncher

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * A panel that slides in on the right over whatever is on screen (the Sources and Quick settings
 * menus). Back, or the same remote button again, closes it.
 */
abstract class SidePanelActivity : Activity() {

    class Row(val key: String, val name: String, val note: String?, val icon: Int,
              val dim: Boolean = false, val highlight: Boolean = false, val open: () -> Unit)

    // The same remote button pressed again while the panel is open: close it
    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        finish()
    }

    override fun finish() {
        super.finish()
        @Suppress("DEPRECATION") overridePendingTransition(0, android.R.anim.fade_out)
    }

    protected fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    /** Builds the panel: a title, optional views on top (like the volume buttons), the rows, and a hint. */
    /** [columns] > 1 lays the rows out as small tiles side by side (Quick settings fits on one screen). */
    protected fun showPanel(title: String, hint: String, rows: List<Row>, top: List<View> = emptyList(),
                            focusKey: String? = null, columns: Int = 1, widthDp: Int = 400, animate: Boolean = true) {
        val compact = columns > 1
        // Redrawing (new info arrived): keep the highlight where it was
        val keep = if (animate) null else (currentFocus?.tag as? String)
        @Suppress("NAME_SHADOWING") val focusKey = keep ?: focusKey
        val root = FrameLayout(this)
        root.setOnClickListener { finish() }                       // (tap outside the panel)

        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            if (compact) setPadding(dp(22), dp(22), dp(22), dp(16)) else setPadding(dp(28), dp(30), dp(28), dp(24))
            background = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(0xF0101411.toInt(), 0xFA08090A.toInt()))
            isClickable = true
        }
        panel.addView(TextView(this).apply {
            text = title
            setTextColor(Color.WHITE); textSize = if (compact) 22f else 26f; typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(8), 0, 0, dp(if (compact) 10 else 16))
        })
        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        top.forEach { list.addView(it) }
        var focus: View? = top.firstOrNull { it.isFocusable } ?: top.firstNotNullOfOrNull { firstFocusable(it) }
        if (compact) {
            for (chunk in rows.chunked(columns)) {
                val line = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
                chunk.forEachIndexed { i, r ->
                    val v = tile(r)
                    line.addView(v, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                        .apply { if (i < columns - 1) marginEnd = dp(8); bottomMargin = dp(8) })
                    if (focus == null || r.key == focusKey) focus = v
                }
                repeat(columns - chunk.size) { line.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f)) }
                list.addView(line)
            }
        } else for (r in rows) {
            if (r.icon == 0) { list.addView(sectionLabel(r.name)); continue }    // (a heading, not a button)
            val v = row(r)
            list.addView(v)
            if (focus == null || r.key == focusKey) focus = v
        }
        panel.addView(ScrollView(this).apply { addView(list); isVerticalScrollBarEnabled = false },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        panel.addView(TextView(this).apply {
            text = hint
            setTextColor(0x99FFFFFF.toInt()); textSize = 13f
            setPadding(dp(8), dp(12), 0, 0)
        })

        root.addView(panel, FrameLayout.LayoutParams(dp(widthDp), ViewGroup.LayoutParams.MATCH_PARENT, Gravity.END))
        setContentView(root)
        if (animate) {
            panel.translationX = dp(60).toFloat(); panel.alpha = 0f
            panel.animate().translationX(0f).alpha(1f).setDuration(160).start()
        }
        focus?.let { f -> f.post { f.requestFocus() } }
    }

    private fun sectionLabel(text: String) = TextView(this).apply {
        this.text = text.uppercase()
        setTextColor(0x99FFFFFF.toInt()); textSize = 12f; letterSpacing = 0.12f; typeface = Typeface.DEFAULT_BOLD
        setPadding(dp(8), dp(14), 0, dp(6))
    }

    /** A heading between rows (a Row with no icon) */
    protected fun heading(text: String) = Row("heading:$text", text, null, 0) {}

    private fun firstFocusable(v: View): View? {
        if (v.isFocusable) return v
        if (v is ViewGroup) for (i in 0 until v.childCount) firstFocusable(v.getChildAt(i))?.let { return it }
        return null
    }

    private fun row(r: Row): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(12))
            makeButton(this)
            tag = r.key
            alpha = if (r.dim) 0.55f else 1f
            setOnClickListener { r.open() }
        }
        row.addView(ImageView(this).apply {
            setImageResource(r.icon)
            setColorFilter(Color.WHITE)
        }, LinearLayout.LayoutParams(dp(28), dp(28)).apply { marginEnd = dp(16) })
        val text = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        text.addView(TextView(this).apply {
            this.text = r.name
            setTextColor(Color.WHITE); textSize = 18f
            if (r.highlight) typeface = Typeface.DEFAULT_BOLD
        })
        if (!r.note.isNullOrEmpty()) text.addView(TextView(this).apply {
            this.text = r.note
            setTextColor(if (r.highlight) 0xFFFF4D4D.toInt() else 0xB3FFFFFF.toInt()); textSize = 13f
        })
        row.addView(text, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        row.layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            .apply { bottomMargin = dp(6) }
        return row
    }

    /** A small tile: icon on the left, name and a short note on the right */
    private fun tile(r: Row): View {
        val t = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(9), dp(8), dp(9))
            makeButton(this)
            tag = r.key
            alpha = if (r.dim) 0.55f else 1f
            setOnClickListener { r.open() }
        }
        t.addView(ImageView(this).apply { setImageResource(r.icon); setColorFilter(Color.WHITE) },
            LinearLayout.LayoutParams(dp(20), dp(20)).apply { marginEnd = dp(10) })
        val text = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        text.addView(TextView(this).apply {
            this.text = r.name; setTextColor(Color.WHITE); textSize = 14f; maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        })
        if (!r.note.isNullOrEmpty()) text.addView(TextView(this).apply {
            this.text = r.note; setTextColor(0xB3FFFFFF.toInt()); textSize = 11f; maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        })
        t.addView(text, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        return t
    }

    /** Focusable, clickable, with the white focus ring and a little grow on focus. */
    protected fun makeButton(v: View) {
        v.isFocusable = true; v.isClickable = true
        v.defaultFocusHighlightEnabled = false
        v.background = rowBackground()
        v.setOnFocusChangeListener { x, has -> x.animate().scaleX(if (has) 1.03f else 1f).scaleY(if (has) 1.03f else 1f).setDuration(100).start() }
    }

    private fun rowBackground() = StateListDrawable().apply {
        fun shape(fill: Int, stroke: Int) = GradientDrawable().apply {
            cornerRadius = dp(12).toFloat(); setColor(fill); if (stroke != 0) setStroke(dp(3), stroke)
        }
        addState(intArrayOf(android.R.attr.state_focused), shape(0x33FFFFFF, Color.WHITE))
        addState(intArrayOf(android.R.attr.state_pressed), shape(0x33FFFFFF, Color.WHITE))
        addState(intArrayOf(), shape(0x0FFFFFFF, 0))
    }

    protected fun start(intent: Intent): Boolean = try {
        startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    } catch (e: Exception) { false }
}
