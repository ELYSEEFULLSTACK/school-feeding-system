import React, { useEffect, useState, useCallback } from 'react';
import { db } from '../firebase';
import { collection, getDocs, doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import jsPDF from 'jspdf';

const CompareStock = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState({});
  const [selectedReport, setSelectedReport] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      let adminId = null;

      // Find adminId from district document
      const adminSnap = await getDocs(collection(db, 'admin'));
      for (const adminDoc of adminSnap.docs) {
        const districtRef = doc(db, `admin/${adminDoc.id}/district/${user.uid}`);
        const districtSnap = await getDoc(districtRef);
        if (districtSnap.exists()) {
          adminId = adminDoc.id;
          break;
        }
      }

      if (!adminId) {
        console.warn('No matching admin found for district');
        setLoading(false);
        return;
      }

      const schoolSnap = await getDocs(
        collection(db, `admin/${adminId}/district/${user.uid}/school`)
      );

      const tempReportsBySector = {};

      for (const schoolDoc of schoolSnap.docs) {
        const schoolData = schoolDoc.data();
        const sector = schoolData.sector || 'Unassigned Sector';
        const schoolRef = schoolDoc.ref;

        // System inventory
        const inventorySnap = await getDocs(collection(schoolRef, 'inventory'));
        const systemInventory = {};
        inventorySnap.forEach(doc => {
          const data = doc.data();
          systemInventory[data.item] = data.quantity;
        });

        // Stock checks
        const checksSnap = await getDocs(collection(schoolRef, 'stock_checks'));
        checksSnap.forEach(doc => {
          const data = doc.data();
          const loc = data.location || null;

          const details = Object.entries(data.quantities || {}).map(
            ([item, reportedQty]) => {
              const systemQty = systemInventory[item] || 0;
              return {
                item,
                reportedQty,
                systemQty,
                difference: reportedQty - systemQty,
              };
            }
          );

          const reportObj = {
            school: schoolData.schoolName || 'Unnamed School',
            date: data.submittedAt?.toDate().toLocaleString() || '',
            details,
            location: loc,
            fieldAgentName: data.fieldAgentName || 'Unknown',
            sector, // Add sector here
          };

          if (!tempReportsBySector[sector]) {
            tempReportsBySector[sector] = [];
          }
          tempReportsBySector[sector].push(reportObj);
        });
      }

      setReports(tempReportsBySector);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetchData();
  }, [user, fetchData]);

  const buildGoogleEarthUrl = (location) => {
    if (!location || !location.latitude || !location.longitude) return null;
    const lat = location.latitude.toFixed(6);
    const lon = location.longitude.toFixed(6);
    const altitude = 7000;
    return `https://earth.google.com/web/@${lat},${lon},${altitude}a,0d,0y,0h,0t,0r`;
  };

  const downloadPdf = () => {
    if (!selectedReport) return;

    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`Stock Report for ${selectedReport.school}`, 10, 15);
    doc.setFontSize(12);
    doc.text(`Date: ${selectedReport.date}`, 10, 25);
    doc.text(`Field Agent: ${selectedReport.fieldAgentName}`, 10, 33);

    const startY = 45;
    const headerHeight = 10;
    const headerColor = '#1E40AF';
    const textColor = '#FFFFFF';

    doc.setFillColor(headerColor);
    doc.rect(10, startY - 7, 180, headerHeight, 'F');

    doc.setTextColor(textColor);
    doc.setFont(undefined, 'bold');
    doc.text('Item', 12, startY);
    doc.text('System Qty', 72, startY);
    doc.text('Reported Qty', 112, startY);
    doc.text('Difference', 152, startY);
    doc.setFont(undefined, 'normal');

    doc.setTextColor('#000000');
    let currentY = startY + 10;
    selectedReport.details.forEach(row => {
      doc.text(row.item, 12, currentY);
      doc.text(String(row.systemQty), 72, currentY);
      doc.text(String(row.reportedQty), 112, currentY);
      doc.text(String(row.difference), 152, currentY);
      currentY += 8;
      if (currentY > 280) {
        doc.addPage();
        currentY = 20;
      }
    });

    doc.save(`Stock_Report_${selectedReport.school.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Compare Stock Reports</h2>

      {loading ? (
        <div>Loading...</div>
      ) : selectedReport ? (
        <div>
          <button
            onClick={() => setSelectedReport(null)}
            className="mb-4 px-4 py-2 bg-gray-300 rounded"
          >
            Back to Reports
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-2">
            <h3 className="text-lg font-semibold">
              {selectedReport.school} - {selectedReport.date}
            </h3>
            <div className="mt-2 sm:mt-0 text-sm font-medium text-gray-700">
              Field Agent: <span className="font-semibold">{selectedReport.fieldAgentName}</span>
            </div>
            {selectedReport.location && (
              <a
                href={buildGoogleEarthUrl(selectedReport.location)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline ml-4 mt-2 sm:mt-0"
                title="View Location in Google Earth"
              >
                View Location in Google Earth
              </a>
            )}
          </div>

          <button
            onClick={downloadPdf}
            className="mb-4 bg-green-600 text-white p-2 px-4 rounded"
          >
            Download Report as PDF
          </button>

          <table className="w-full border border-gray-300 text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="p-2 border">Item</th>
                <th className="p-2 border">System Qty</th>
                <th className="p-2 border">Reported Qty</th>
                <th className="p-2 border">Difference</th>
              </tr>
            </thead>
            <tbody>
              {selectedReport.details.map((row, idx) => (
                <tr key={idx} className={row.difference !== 0 ? 'bg-red-100' : ''}>
                  <td className="p-2 border">{row.item}</td>
                  <td className="p-2 border">{row.systemQty}</td>
                  <td className="p-2 border">{row.reportedQty}</td>
                  <td className="p-2 border">{row.difference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        Object.keys(reports).length > 0 ? (
          Object.entries(reports).map(([sector, sectorReports]) => (
            <div key={sector} className="mb-6">
              <h3 className="text-lg font-bold mb-2">Sector: {sector}</h3>
              <table className="w-full border border-gray-300 text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="p-2 border">School</th>
                    <th className="p-2 border">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {sectorReports.map((report, idx) => (
                    <tr
                      key={idx}
                      className="cursor-pointer hover:bg-gray-100"
                      onClick={() => setSelectedReport(report)}
                    >
                      <td className="p-2 border text-blue-600 underline">{report.school}</td>
                      <td className="p-2 border">{report.date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        ) : (
          <div>No reports available</div>
        )
      )}
    </div>
  );
};

export default CompareStock;
