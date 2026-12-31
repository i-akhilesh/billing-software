import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { format } from 'date-fns';

const escapeHtml = (str) => {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
};

const formatCurrency = (num) => {
    return (parseFloat(num) || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

const paginateReportInvoices = (invoices = []) => {
    const total = invoices.length;
    const singlePageLimit = 14;
    const page1Limit = 16;
    const middlePageLimit = 22;
    const lastPageLimit = 18;

    if (total <= singlePageLimit) {
        return [{
            pageNumber: 1,
            totalPages: 1,
            isFirstPage: true,
            isLastPage: true,
            items: invoices,
            startIndex: 0
        }];
    }

    const pages = [];
    let currentIndex = 0;

    const p1Items = invoices.slice(0, page1Limit);
    pages.push({
        pageNumber: 1,
        isFirstPage: true,
        isLastPage: false,
        items: p1Items,
        startIndex: 0
    });
    currentIndex += p1Items.length;

    let remaining = invoices.slice(currentIndex);
    let pageNum = 2;

    while (remaining.length > 0) {
        if (remaining.length <= lastPageLimit) {
            pages.push({
                pageNumber: pageNum,
                isFirstPage: false,
                isLastPage: true,
                items: remaining,
                startIndex: currentIndex
            });
            break;
        } else if (remaining.length <= middlePageLimit) {
            const half = Math.ceil(remaining.length / 2);
            pages.push({
                pageNumber: pageNum++,
                isFirstPage: false,
                isLastPage: false,
                items: remaining.slice(0, half),
                startIndex: currentIndex
            });
            currentIndex += half;
            pages.push({
                pageNumber: pageNum,
                isFirstPage: false,
                isLastPage: true,
                items: remaining.slice(half),
                startIndex: currentIndex
            });
            break;
        } else {
            pages.push({
                pageNumber: pageNum++,
                isFirstPage: false,
                isLastPage: false,
                items: remaining.slice(0, middlePageLimit),
                startIndex: currentIndex
            });
            currentIndex += middlePageLimit;
            remaining = remaining.slice(middlePageLimit);
        }
    }

    const totalPages = pages.length;
    return pages.map(p => ({ ...p, totalPages }));
};

/**
 * Generates an A4 Landscape CA Tax & Audit Statement PDF using pure inline hex styles
 * so it never crashes on Tailwind v4 oklch() color variables and never cuts rows across pages.
 */
export const generateCATaxReportPDF = async ({
    invoices,
    financialSummary,
    customerMap,
    startDate,
    endDate,
    convertLegacyMarathi
}) => {
    if (!invoices || invoices.length === 0) {
        throw new Error('No invoices found in the selected date range to export');
    }

    if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
    }

    const pages = paginateReportInvoices(invoices);
    const periodLabel = `${format(new Date(startDate), 'dd MMM yyyy')} — ${format(new Date(endDate), 'dd MMM yyyy')}`;
    const generatedAt = format(new Date(), 'dd-MMM-yyyy, hh:mm a');

    // Create isolated off-screen container
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-99999px';
    container.style.top = '0';
    container.style.width = '1123px'; // A4 Landscape width at 96 DPI
    container.style.backgroundColor = '#ffffff';
    container.style.zIndex = '-9999';
    container.style.pointerEvents = 'none';
    document.body.appendChild(container);

    try {
        container.innerHTML = pages.map((page) => {
            const headerHtml = page.isFirstPage
                ? `
                    <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2.5px solid #1d4ed8; padding-bottom:12px; margin-bottom:14px;">
                        <div>
                            <div style="display:inline-block; background-color:#dbeafe; color:#1e40af; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:0.6px; padding:3px 10px; border-radius:999px; margin-bottom:4px;">
                                Official CA Tax &amp; Audit Statement
                            </div>
                            <h1 style="font-size:22px; font-weight:800; color:#1d4ed8; margin:0; letter-spacing:-0.3px;">
                                Shri Brahmchaitanya Enterprises
                            </h1>
                            <div style="font-size:10.5px; color:#4b5563; margin-top:4px; line-height:1.45;">
                                N-11, B 19/4, Subhashchandra Bose Nagar, Hudco, Chh. Sambhaji Nagar - 431003<br/>
                                <strong>GSTIN:</strong> 27AWRPP6364M1ZI &nbsp;|&nbsp; <strong>Unique Code:</strong> VAMHAU00097869 &nbsp;|&nbsp; <strong>Phone:</strong> +91 81809 19544
                            </div>
                        </div>
                        <div style="text-align:right; background-color:#eff6ff; padding:10px 14px; border-radius:8px; border:1px solid #bfdbfe; min-width:250px;">
                            <div style="font-size:9.5px; font-weight:700; color:#374151; text-transform:uppercase;">Statement Period</div>
                            <div style="font-size:13px; font-weight:800; color:#1d4ed8; margin-top:2px;">${escapeHtml(periodLabel)}</div>
                            <div style="font-size:10px; font-weight:600; color:#b45309; margin-top:3px;">Composition Scheme (GST Composition Dealer)</div>
                            <div style="font-size:9px; color:#6b7280; margin-top:2px;">Generated: ${escapeHtml(generatedAt)}</div>
                        </div>
                    </div>

                    <div style="display:grid; grid-template-columns:repeat(6, 1fr); gap:10px; margin-bottom:14px;">
                        <div style="background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:8px; padding:10px 12px;">
                            <div style="font-size:10px; font-weight:600; color:#6b7280;">Invoices</div>
                            <div style="font-size:16px; font-weight:800; color:#111827; margin-top:2px;">${financialSummary.totalInvoices}</div>
                            <div style="font-size:9px; color:#6b7280; margin-top:2px;">${financialSummary.paidCount} Paid • ${financialSummary.unpaidCount + financialSummary.partialCount} Due</div>
                        </div>
                        <div style="background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:8px; padding:10px 12px;">
                            <div style="font-size:10px; font-weight:600; color:#6b7280;">Gross Turnover</div>
                            <div style="font-size:16px; font-weight:800; color:#4338ca; margin-top:2px;">₹${formatCurrency(financialSummary.totalTurnover)}</div>
                            <div style="font-size:9px; color:#6b7280; margin-top:2px;">Pre-discount subtotal</div>
                        </div>
                        <div style="background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:8px; padding:10px 12px;">
                            <div style="font-size:10px; font-weight:600; color:#6b7280;">Discounts</div>
                            <div style="font-size:16px; font-weight:800; color:#b45309; margin-top:2px;">₹${formatCurrency(financialSummary.totalDiscount)}</div>
                            <div style="font-size:9px; color:#6b7280; margin-top:2px;">Total rebate granted</div>
                        </div>
                        <div style="background-color:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:10px 12px;">
                            <div style="font-size:10px; font-weight:700; color:#1d4ed8;">Net Billed (CA)</div>
                            <div style="font-size:16px; font-weight:800; color:#1e40af; margin-top:2px;">₹${formatCurrency(financialSummary.totalNetBilled)}</div>
                            <div style="font-size:9px; color:#1d4ed8; margin-top:2px; font-weight:600;">Taxable Turnover Basis</div>
                        </div>
                        <div style="background-color:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:10px 12px;">
                            <div style="font-size:10px; font-weight:700; color:#047857;">Total Collected</div>
                            <div style="font-size:16px; font-weight:800; color:#065f46; margin-top:2px;">₹${formatCurrency(financialSummary.totalPaid)}</div>
                            <div style="font-size:9px; color:#047857; margin-top:2px; font-weight:600;">Cash / Bank Receipts</div>
                        </div>
                        <div style="background-color:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:10px 12px;">
                            <div style="font-size:10px; font-weight:700; color:#b91c1c;">Outstanding Due</div>
                            <div style="font-size:16px; font-weight:800; color:#991b1b; margin-top:2px;">₹${formatCurrency(financialSummary.totalBalanceDue)}</div>
                            <div style="font-size:9px; color:#b91c1c; margin-top:2px; font-weight:600;">Pending Receivables</div>
                        </div>
                    </div>
                `
                : `
                    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1.5px solid #cbd5e1; padding-bottom:6px; margin-bottom:12px; font-size:10.5px; color:#475569;">
                        <div style="font-weight:700; color:#1d4ed8;">Shri Brahmchaitanya Enterprises • CA Tax &amp; Audit Statement</div>
                        <div>Period: ${escapeHtml(periodLabel)} &nbsp;|&nbsp; Page ${page.pageNumber} of ${page.totalPages}</div>
                    </div>
                `;

            const rowsHtml = page.items.map((inv, idx) => {
                const sr = page.startIndex + idx + 1;
                const cust = customerMap.get(inv.customerId);
                const rawName = cust?.name || inv.customerName || 'Customer';
                const custName = convertLegacyMarathi ? convertLegacyMarathi(rawName) : rawName;
                const custGstin = cust?.gstin || inv.customerGstin || '-';

                const gross = (inv.items || []).reduce(
                    (sum, it) => sum + ((parseFloat(it.quantity) || 0) * (parseFloat(it.price) || 0)),
                    0
                );
                const discount = parseFloat(inv.discount) || 0;
                const net = parseFloat(inv.total) || Math.max(0, gross - discount);
                const paid = (inv.payments || []).reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0)
                    + (inv.status === 'Paid' && (!inv.payments || inv.payments.length === 0) ? net : 0);
                const bal = Math.max(0, net - paid);
                const status = inv.status || 'Draft';

                const statusColors = status === 'Paid'
                    ? 'background-color:#dcfce7; color:#166534;'
                    : status === 'Partial'
                        ? 'background-color:#fef3c7; color:#92400e;'
                        : 'background-color:#fee2e2; color:#991b1b;';

                return `
                    <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'}; border-bottom:1px solid #e2e8f0; font-size:10.5px;">
                        <td style="padding:5px 6px; text-align:center; font-family:monospace; color:#64748b; border-right:1px solid #f1f5f9;">${sr}</td>
                        <td style="padding:5px 8px; white-space:nowrap; font-weight:500; color:#1e293b; border-right:1px solid #f1f5f9;">${inv.date ? format(new Date(inv.date), 'dd-MM-yyyy') : '-'}</td>
                        <td style="padding:5px 8px; font-family:monospace; font-weight:700; color:#1d4ed8; white-space:nowrap; border-right:1px solid #f1f5f9;">${escapeHtml(inv.invoiceNumber || '')}</td>
                        <td style="padding:5px 8px; font-weight:600; color:#0f172a; border-right:1px solid #f1f5f9; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(custName)}</td>
                        <td style="padding:5px 8px; font-family:monospace; font-size:9.5px; color:#475569; border-right:1px solid #f1f5f9;">${escapeHtml(custGstin)}</td>
                        <td style="padding:5px 8px; text-align:right; color:#334155; border-right:1px solid #f1f5f9;">₹${formatCurrency(gross)}</td>
                        <td style="padding:5px 8px; text-align:right; color:#64748b; border-right:1px solid #f1f5f9;">${discount > 0 ? `-₹${formatCurrency(discount)}` : '-'}</td>
                        <td style="padding:5px 8px; text-align:right; font-weight:700; color:#0f172a; border-right:1px solid #f1f5f9;">₹${formatCurrency(net)}</td>
                        <td style="padding:5px 8px; text-align:right; font-weight:600; color:#047857; border-right:1px solid #f1f5f9;">₹${formatCurrency(paid)}</td>
                        <td style="padding:5px 8px; text-align:right; font-weight:700; color:#b91c1c; border-right:1px solid #f1f5f9;">₹${formatCurrency(bal)}</td>
                        <td style="padding:5px 6px; text-align:center;">
                            <span style="display:inline-block; padding:2px 8px; border-radius:999px; font-size:9px; font-weight:700; ${statusColors}">${escapeHtml(status)}</span>
                        </td>
                    </tr>
                `;
            }).join('');

            const totalsRowHtml = page.isLastPage
                ? `
                    <tfoot>
                        <tr style="background-color:#eff6ff; border-top:2px solid #1d4ed8; font-size:11px; font-weight:800; color:#111827;">
                            <td colspan="5" style="padding:7px 10px; text-align:right; color:#1e40af; text-transform:uppercase;">
                                Grand Totals (${financialSummary.totalInvoices} Invoices):
                            </td>
                            <td style="padding:7px 8px; text-align:right; color:#111827;">₹${formatCurrency(financialSummary.totalTurnover)}</td>
                            <td style="padding:7px 8px; text-align:right; color:#b45309;">-₹${formatCurrency(financialSummary.totalDiscount)}</td>
                            <td style="padding:7px 8px; text-align:right; color:#1e40af; font-weight:900;">₹${formatCurrency(financialSummary.totalNetBilled)}</td>
                            <td style="padding:7px 8px; text-align:right; color:#047857;">₹${formatCurrency(financialSummary.totalPaid)}</td>
                            <td style="padding:7px 8px; text-align:right; color:#b91c1c;">₹${formatCurrency(financialSummary.totalBalanceDue)}</td>
                            <td></td>
                        </tr>
                    </tfoot>
                `
                : '';

            const signatureFooterHtml = page.isLastPage
                ? `
                    <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-top:18px; padding-top:10px; border-top:1px solid #cbd5e1; font-size:9.5px; color:#4b5563;">
                        <div>
                            <div style="font-weight:700; color:#1f2937;">Notes for Chartered Accountant / Audit:</div>
                            <div>• Composition Scheme Dealer (not eligible to collect GST on supply).</div>
                            <div>• Chronological invoice schedule from ${escapeHtml(format(new Date(startDate), 'dd-MM-yyyy'))} to ${escapeHtml(format(new Date(endDate), 'dd-MM-yyyy'))}.</div>
                        </div>
                        <div style="text-align:center; width:220px;">
                            <div style="font-weight:700; color:#1d4ed8; margin-bottom:26px;">For Shri Brahmchaitanya Enterprises</div>
                            <div style="border-top:1px solid #111827; padding-top:3px; font-weight:700; color:#111827;">Authorised Signatory</div>
                        </div>
                    </div>
                `
                : '';

            return `
                <div class="ca-pdf-page" style="width:1123px; min-height:${pages.length === 1 ? 'auto' : '794px'}; box-sizing:border-box; padding:26px 32px; background-color:#ffffff; color:#0f172a; font-family:system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; display:flex; flex-direction:column; justify-content:space-between;">
                    <div>
                        ${headerHtml}
                        <table style="width:100%; table-layout:fixed; border-collapse:collapse; border:1px solid #cbd5e1;">
                            <colgroup>
                                <col style="width:36px;" />
                                <col style="width:82px;" />
                                <col style="width:92px;" />
                                <col style="width:auto;" />
                                <col style="width:118px;" />
                                <col style="width:86px;" />
                                <col style="width:76px;" />
                                <col style="width:92px;" />
                                <col style="width:86px;" />
                                <col style="width:86px;" />
                                <col style="width:68px;" />
                            </colgroup>
                            <thead>
                                <tr style="background-color:#1e3a8a; color:#ffffff; font-size:9.5px; font-weight:700; text-transform:uppercase;">
                                    <th style="padding:7px 4px; text-align:center; border-right:1px solid #3b82f6;">Sr.</th>
                                    <th style="padding:7px 8px; text-align:left; border-right:1px solid #3b82f6;">Date</th>
                                    <th style="padding:7px 8px; text-align:left; border-right:1px solid #3b82f6;">Invoice #</th>
                                    <th style="padding:7px 8px; text-align:left; border-right:1px solid #3b82f6;">Customer Name</th>
                                    <th style="padding:7px 8px; text-align:left; border-right:1px solid #3b82f6;">GSTIN</th>
                                    <th style="padding:7px 8px; text-align:right; border-right:1px solid #3b82f6;">Gross (₹)</th>
                                    <th style="padding:7px 8px; text-align:right; border-right:1px solid #3b82f6;">Discount</th>
                                    <th style="padding:7px 8px; text-align:right; border-right:1px solid #3b82f6;">Total (₹)</th>
                                    <th style="padding:7px 8px; text-align:right; border-right:1px solid #3b82f6;">Paid (₹)</th>
                                    <th style="padding:7px 8px; text-align:right; border-right:1px solid #3b82f6;">Balance</th>
                                    <th style="padding:7px 6px; text-align:center;">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rowsHtml}
                            </tbody>
                            ${totalsRowHtml}
                        </table>
                    </div>

                    <div>
                        ${signatureFooterHtml}
                        <div style="border-top:1px solid #e2e8f0; padding-top:5px; margin-top:10px; display:flex; justify-content:space-between; font-size:8.5px; color:#94a3b8;">
                            <div>Shri Brahmchaitanya Enterprises • GSTIN: 27AWRPP6364M1ZI</div>
                            <div>Page ${page.pageNumber} of ${page.totalPages}</div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        const pageElements = container.querySelectorAll('.ca-pdf-page');
        const pdf = new jsPDF({
            orientation: 'landscape',
            unit: 'mm',
            format: 'a4',
            compress: true
        });

        const pdfWidth = pdf.internal.pageSize.getWidth();   // 297 mm
        const pdfHeight = pdf.internal.pageSize.getHeight(); // 210 mm

        for (let i = 0; i < pageElements.length; i++) {
            if (i > 0) pdf.addPage();

            const canvas = await html2canvas(pageElements[i], {
                scale: 2,
                useCORS: true,
                logging: false,
                backgroundColor: '#ffffff',
                windowWidth: 1123
            });

            const imgData = canvas.toDataURL('image/jpeg', 0.95);
            const contentHeight = (canvas.height * pdfWidth) / canvas.width;
            const targetHeight = Math.min(contentHeight, pdfHeight);

            pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, targetHeight, undefined, 'FAST');
        }

        pdf.save(`CA_Tax_Report_${startDate}_to_${endDate}.pdf`);
    } finally {
        if (container.parentNode) {
            container.parentNode.removeChild(container);
        }
    }
};
