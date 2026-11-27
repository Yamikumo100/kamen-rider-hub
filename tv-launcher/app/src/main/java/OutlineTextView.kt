package com.myhome.tvlauncher

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.AttributeSet
import android.widget.TextClock
import android.widget.TextView

/*
 * Bold text with a solid outline, used for every piece of text in the launcher
 * so it stays readable on any background.
 *
 *   OUTLINE_COLOR   the outline color
 *   OUTLINE_RATIO   outline thickness as a share of the text size (0.075 = 7.5%)
 *   OUTLINE_MIN_DP  thinnest outline allowed, for small text
 */
private const val OUTLINE_COLOR = Color.WHITE
private const val OUTLINE_RATIO = 0.075f
private const val OUTLINE_MIN_DP = 1.5f

private fun outlineWidth(view: TextView): Float =
    maxOf(view.textSize * OUTLINE_RATIO, OUTLINE_MIN_DP * view.resources.displayMetrics.density)

/** Adds room around the text so the outline is never trimmed at the edges. */
private fun addOutlinePadding(view: TextView) {
    val pad = Math.ceil(outlineWidth(view).toDouble()).toInt() + 1
    view.setPadding(view.paddingLeft + pad, view.paddingTop + pad, view.paddingRight + pad, view.paddingBottom + pad)
}

/**
 * Draws the outline straight from the text layout. TextView's own drawing trims anything
 * outside the text area, which would cut the outline off on the sides.
 */
private fun drawOutline(view: TextView, canvas: Canvas) {
    val textLayout = view.layout ?: return
    val p = view.paint
    val oldColor = p.color
    p.style = Paint.Style.STROKE
    p.strokeWidth = outlineWidth(view) * 2f   // half of the stroke sits under the fill
    p.strokeJoin = Paint.Join.ROUND
    p.color = OUTLINE_COLOR

    canvas.save()
    canvas.translate(view.compoundPaddingLeft.toFloat(), view.extendedPaddingTop.toFloat())
    textLayout.draw(canvas)
    canvas.restore()

    p.style = Paint.Style.FILL
    p.strokeWidth = 0f
    p.color = oldColor
}

class OutlineTextView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : TextView(context, attrs, defStyleAttr) {

    init { addOutlinePadding(this) }

    override fun onDraw(canvas: Canvas) {
        drawOutline(this, canvas)
        super.onDraw(canvas)
    }
}

/** Same outline for the clock and date. */
class OutlineTextClock @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : TextClock(context, attrs, defStyleAttr) {

    init { addOutlinePadding(this) }

    override fun onDraw(canvas: Canvas) {
        drawOutline(this, canvas)
        super.onDraw(canvas)
    }
}
